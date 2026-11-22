import { SubScreen } from "@/components/SubScreen";
import { MODEL } from "@/lib/claude/client";
import { monthLabel, todayIn } from "@/lib/dates";
import { fmt } from "@/lib/format";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";
import { monthUsage } from "@/lib/server/usage";

export const metadata = { title: "Usage" };

export default async function UsagePage() {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const month = todayIn(settings.timezone).slice(0, 7);
  const u = await monthUsage(supabase, userId, month);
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
      <p className="text-sm text-muted">{monthLabel(month)}, your messages only.</p>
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
