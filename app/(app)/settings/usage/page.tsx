import { SubScreen } from "@/components/SubScreen";
import { MODEL, SPEND_CAP_USD } from "@/lib/claude/client";
import { monthLabel, todayIn } from "@/lib/dates";
import { fmt } from "@/lib/format";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";
import { householdMonthSpend, monthUsage } from "@/lib/server/usage";

export const metadata = { title: "Usage" };

export default async function UsagePage() {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const month = todayIn(settings.timezone).slice(0, 7);
  const [u, home] = await Promise.all([monthUsage(supabase, userId, month), householdMonthSpend(supabase, month)]);
  const pct = SPEND_CAP_USD > 0 ? Math.min(100, (home.spent / SPEND_CAP_USD) * 100) : 0;
  const rows: Array<[string, string]> = [
    ["Claude replies", fmt(u.calls)],
    ["Input tokens", fmt(u.tokens_in)],
    ["Cached input read", fmt(u.tokens_cache_read)],
    ["Cached input written", fmt(u.tokens_cache_write)],
    ["Output tokens", fmt(u.tokens_out)],
    ["Estimated cost", u.est_cost == null ? "–" : `$${u.est_cost.toFixed(2)}`],
  ];
  return (
    <SubScreen title="Usage">
      <div className="flex flex-col gap-1 rounded-xl border border-line p-4">
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium">Household this month</span>
          <span className={pct >= 100 ? "text-red-600 dark:text-red-400" : "text-muted"}>
            ~${home.spent.toFixed(2)}
            {SPEND_CAP_USD > 0 && ` of $${SPEND_CAP_USD.toFixed(2)} cap`}
          </span>
        </div>
        {SPEND_CAP_USD > 0 && (
          <div className="h-2.5 overflow-hidden rounded-full bg-surface">
            <div className={`h-full rounded-full ${pct >= 100 ? "bg-red-500" : "bg-accent"}`} style={{ width: `${pct}%` }} />
          </div>
        )}
        <span className="text-xs text-muted">
          {home.calls} Claude replies for both of you. At the cap, the Log stops until next month; Quick add still works.
        </span>
      </div>
      <p className="text-sm text-muted">{monthLabel(month)}, your messages only:</p>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-t border-line">
              <td className="py-2">{k}</td>
              <td className="py-2 text-right tabular-nums">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-muted">
        Model: {MODEL}. The estimate uses list prices; check the Anthropic console for the real bill.
      </p>
    </SubScreen>
  );
}
