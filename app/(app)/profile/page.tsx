import { Award, ChartLine, Lock, Settings as Gear } from "lucide-react";
import Link from "next/link";
import { AvatarEditor } from "@/components/game/AvatarEditor";
import { StatHex } from "@/components/game/StatHex";
import { Avatar, type AvatarLook } from "@/components/home/Avatar";
import { addDays, todayIn, weekStart } from "@/lib/dates";
import { fmt } from "@/lib/format";
import { loadGameHome } from "@/lib/game/home";
import { displayName } from "@/lib/home";
import { STAT_HELP, type Stats } from "@/lib/game/stats";
import { getSettings } from "@/lib/server/data";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Profile" };

const WEEKS = 12;

// Profile (docs/06): avatar, stats hex, XP by week, badges, streak heatmap, links to Progress and Settings.
export default async function ProfilePage() {
  const session = await requireSession();
  const { supabase, userId, email } = session;
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const from = addDays(weekStart(today), -7 * (WEEKS - 1));
  const [game, events, all, mine] = await Promise.all([
    loadGameHome(session),
    supabase.from("xp_events").select("date, xp").eq("user_id", userId).gte("date", from),
    supabase.from("achievements").select("key, title, description, hint").order("position"),
    supabase.from("user_achievements").select("achievement_key, unlocked_at").eq("user_id", userId),
  ]);
  const me = game.me;
  const name = displayName(settings.display_name, email);
  const byDay = new Map<string, number>();
  for (const e of events.data ?? []) byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.xp);
  const weeks = Array.from({ length: WEEKS }, (_, i) => addDays(from, 7 * i));
  const weekXp = weeks.map((w) => Array.from({ length: 7 }, (_, d) => byDay.get(addDays(w, d)) ?? 0).reduce((a, b) => a + b, 0));
  const maxWeek = Math.max(1, ...weekXp);
  const got = new Map((mine.data ?? []).map((m) => [m.achievement_key, m.unlocked_at]));
  const shade = (xp: number) => (xp === 0 ? "var(--track)" : xp < 100 ? "color-mix(in srgb, var(--accent) 30%, transparent)" : xp < 200 ? "color-mix(in srgb, var(--accent) 60%, transparent)" : "var(--accent)");

  return (
    <section className="flex flex-col gap-4 px-4 pt-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl">Profile</h1>
        <Link href="/settings" aria-label="Settings" className="-mr-2 flex min-h-11 min-w-11 items-center justify-center text-muted">
          <Gear className="h-6 w-6" aria-hidden />
        </Link>
      </div>

      <div className="card flex items-center gap-4 p-4">
        <Avatar look={me.avatar as AvatarLook} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-xl font-black">{name}</div>
          <div className="text-sm text-link">
            LV {me.level} · {me.title}
          </div>
          <div className="num text-sm text-muted">
            {fmt(me.xp_total)} XP total · <span className="text-gold-ink">{fmt(me.coins)} coins</span>
          </div>
        </div>
      </div>
      <AvatarEditor look={me.avatar as AvatarLook} level={me.level} />

      <div className="card flex flex-col items-center gap-2 p-4">
        <h2 className="self-start text-lg">Stats</h2>
        <StatHex stats={me.stats as Partial<Stats>} />
        <details className="w-full text-sm">
          <summary className="flex min-h-11 cursor-pointer items-center text-link">What moves each stat</summary>
          <ul className="flex flex-col gap-1.5 pb-2">
            {(Object.keys(STAT_HELP) as Array<keyof Stats>).map((k) => (
              <li key={k}>
                <strong>{k.toUpperCase()}</strong> <span className="text-muted">{STAT_HELP[k]}</span>
              </li>
            ))}
          </ul>
        </details>
        <p className="self-start text-xs text-muted">Recalculated each night from the last 28 days.</p>
      </div>

      <div className="card flex flex-col gap-3 p-4">
        <h2 className="text-lg">Streaks</h2>
        <div className="grid grid-cols-3 gap-2 text-center text-sm">
          {(["log", "protein", "training"] as const).map((k) => (
            <div key={k}>
              <div className="num text-xl">{me.streaks[k]?.current ?? 0}</div>
              <div className="text-muted">
                {k} · best {me.streaks[k]?.best ?? 0}
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-12 gap-1" role="img" aria-label="XP per day, last 12 weeks">
          {weeks.map((w) => (
            <div key={w} className="flex flex-col gap-1">
              {Array.from({ length: 7 }, (_, d) => {
                const date = addDays(w, d);
                return <span key={d} title={`${date}: ${byDay.get(date) ?? 0} XP`} className="aspect-square rounded-[4px]" style={{ background: date > today ? "transparent" : shade(byDay.get(date) ?? 0) }} />;
              })}
            </div>
          ))}
        </div>
        <h3 className="pt-1 text-sm text-muted">XP per week</h3>
        <div className="flex h-20 items-end gap-1" role="img" aria-label={`XP per week: ${weekXp.join(", ")}`}>
          {weekXp.map((x, i) => (
            <span key={i} className="flex-1 rounded-t-md bg-accent" style={{ height: `${Math.max(3, (x / maxWeek) * 100)}%`, opacity: x ? 1 : 0.25 }} />
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="text-lg">Badges</h2>
        <ul className="grid grid-cols-3 gap-2">
          {(all.data ?? []).map((a) => {
            const at = got.get(a.key);
            return (
              <li key={a.key} className={`card flex flex-col items-center gap-1 p-2 text-center ${at ? "card-done" : ""}`} title={at ? a.description : (a.hint ?? "")}>
                <span className={`tile ${at ? "bg-gold" : "bg-track"}`}>{at ? <Award className="h-6 w-6 text-[#422006]" aria-hidden /> : <Lock className="h-5 w-5 text-muted" aria-hidden />}</span>
                <span className={`text-xs font-black ${at ? "" : "text-muted"}`}>{a.title}</span>
                <span className="text-[11px] leading-tight text-muted">{at ? a.description : a.hint}</span>
              </li>
            );
          })}
        </ul>
      </div>

      <Link href="/progress" className="btn-secondary flex items-center justify-center gap-2">
        <ChartLine className="h-5 w-5" aria-hidden /> Progress charts
      </Link>
      <Link href="/settings" className="btn-secondary mb-4 flex items-center justify-center gap-2">
        <Gear className="h-5 w-5" aria-hidden /> Settings
      </Link>
    </section>
  );
}
