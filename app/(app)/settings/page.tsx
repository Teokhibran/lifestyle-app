import Link from "next/link";
import { Screen } from "@/components/Screen";
import { money, fmt } from "@/lib/format";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";
import { signOut } from "../../(auth)/login/actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, email } = await requireSession();
  const { settings: s, household } = await getSettings(supabase);

  const items = [
    {
      href: "/settings/targets",
      title: "Targets and budget",
      detail: `${fmt(s.kcal)} kcal · ${fmt(s.protein_g)} g protein · ${money(household.weekly_budget, s.currency)}/week`,
    },
    {
      href: "/settings/body",
      title: "Goal and body",
      detail: `Goal ${fmt(s.goal_weight_kg, 1)} kg · ${fmt(s.height_cm)} cm`,
    },
    { href: "/settings/region", title: "Time zone and currency", detail: `${s.timezone} · ${s.currency}` },
    {
      href: "/settings/schedule",
      title: "Schedule",
      detail: `${fmt(s.sessions_per_week)} sessions/week · cook ${s.cook_days.join(", ") || "–"}`,
    },
    { href: "/settings/data", title: "Data", detail: "Import and export CSV" },
  ];

  return (
    <Screen title="Settings">
      <ul className="divide-y divide-line rounded-xl border border-line">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="flex min-h-14 items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1">
                <span className="block">{i.title}</span>
                <span className="block truncate text-sm text-muted">{i.detail}</span>
              </span>
              <span className="text-muted">›</span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="rounded-xl border border-line p-4">
        <p className="text-sm text-muted">Signed in as</p>
        <p className="break-all">{email}</p>
      </div>
      <form action={signOut}>
        <button type="submit" className="btn-secondary w-full">
          Sign out
        </button>
      </form>
    </Screen>
  );
}
