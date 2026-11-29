import Link from "next/link";
import { Screen } from "@/components/Screen";
import { ScreenInfo } from "@/components/ScreenInfo";
import { money, fmt } from "@/lib/format";
import { todayIn } from "@/lib/dates";
import { countFoods, getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";
import { monthUsage } from "@/lib/server/usage";
import { signOut } from "../../(auth)/login/actions";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase, email, userId } = await requireSession();
  const { settings: s, household } = await getSettings(supabase);
  const [foodCount, usage] = await Promise.all([
    countFoods(supabase, userId),
    monthUsage(supabase, userId, todayIn(s.timezone).slice(0, 7)),
  ]);

  const items = [
    {
      href: "/settings/look",
      title: "Look",
      detail: `${s.theme === "system" ? "Follow iPhone" : s.theme === "dark" ? "Dark" : "Bright"}${s.display_name ? ` · ${s.display_name}` : ""}`,
    },
    { href: "/settings/habits", title: "Habits", detail: "Your own daily or weekly habits, as quests" },
    { href: "/shop", title: "Reward shop", detail: "Spend coins on real-life rewards (shared)" },
    { href: "/settings/game", title: "Game", detail: `XP values · ${s.show_game_to_partner === false ? "hidden from partner" : "level shown to partner"}` },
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
    { href: "/settings/program", title: "Program", detail: "Exercises, sets, rep ranges, steps" },
    { href: "/settings/notes", title: "Notes", detail: "Rules, cooking, stores and prices" },
    {
      href: "/settings/reminders",
      title: "Reminders",
      detail: [
        s.reminders?.food_log?.on ? `food ${s.reminders.food_log.time}` : null,
        s.reminders?.weigh_in?.on ? `weigh-in ${s.reminders.weigh_in.day ?? "sat"}` : null,
        s.reminders?.start_week?.on ? `plan ${s.reminders.start_week.day} ${s.reminders.start_week.time}` : null,
        s.reminders?.cook?.on ? "cook days" : null,
      ]
        .filter(Boolean)
        .join(" · ") || "off",
    },
    { href: "/settings/foods", title: "Saved foods", detail: `${foodCount} saved` },
    { href: "/settings/shortcut", title: "Shortcut", detail: "Share sheet → Save to Lifestyle (recipe links)" },
    { href: "/settings/data", title: "Data", detail: "Import and export CSV" },
    {
      href: "/settings/usage",
      title: "Usage",
      detail:
        usage.est_cost == null
          ? `${usage.calls} Claude replies this month`
          : `${usage.calls} Claude replies · ~$${usage.est_cost.toFixed(2)} this month`,
    },
  ];

  return (
    <Screen title="Settings">
      <ul className="divide-y divide-line card">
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
      <div className="card p-4">
        <p className="text-sm text-muted">Signed in as</p>
        <p className="break-all">{email}</p>
      </div>
      <form action={signOut}>
        <button type="submit" className="btn-secondary w-full">
          Sign out
        </button>
      </form>
      <ScreenInfo />
    </Screen>
  );
}
