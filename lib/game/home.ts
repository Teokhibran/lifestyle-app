// Everything Home needs from the game in one call (GET /api/game and the Home page).
import "server-only";
import type { Session } from "@/lib/server/session";
import { addDays, weekStart } from "@/lib/dates";
import { computeBoss, type BossView } from "./boss-server";
import { catchUp, gameCtx, syncQuests, type QuestView } from "./engine";
import { levelFromXp } from "./levels";

export type Player = { user_id: string; display_name: string; level: number; title: string; avatar: Record<string, unknown>; streaks: Record<string, number>; boss_damage: number | null };
export type GameHome = {
  me: {
    level: number;
    title: string;
    xp_total: number;
    into: number;
    span: number;
    coins: number;
    avatar: Record<string, unknown>;
    stats: Record<string, number>;
    level_seen: number;
    streaks: Record<string, { current: number; best: number; shields: number }>;
    quests: QuestView[];
    dayReport: { date: string; xp: number; quests_done: number; line: string | null; rings: Record<string, unknown> } | null;
  };
  partner: Player | null;
  boss: BossView | null;
};

export async function loadGameHome(session: Session): Promise<GameHome> {
  const c = await gameCtx(session.userId);
  await catchUp(session.userId, c);
  const week = weekStart(c.today);
  const boss = await computeBoss(c, week).catch((e) => (console.error("boss", e), null));
  const [st, streaks, q, report, players] = await Promise.all([
    c.db.from("game_state").select("*").eq("user_id", c.userId).single(),
    c.db.from("streaks").select("kind, current, best, shields").eq("user_id", c.userId).in("kind", ["log", "protein", "training"]),
    syncQuests(c, c.today),
    c.db.from("day_reports").select("date, xp, quests_done, line, rings, seen_at").eq("user_id", c.userId).eq("date", addDays(c.today, -1)).is("seen_at", null).maybeSingle(),
    session.supabase.rpc("household_players", { p_week: week }),
  ]);
  const s = st.data!;
  const l = levelFromXp(s.xp_total);
  return {
    me: {
      level: l.level,
      title: s.title,
      xp_total: s.xp_total,
      into: l.into,
      span: l.span,
      coins: s.coins,
      avatar: s.avatar ?? {},
      stats: s.stats ?? {},
      level_seen: s.level_seen ?? 1,
      streaks: Object.fromEntries((streaks.data ?? []).map((r) => [r.kind, { current: r.current, best: r.best, shields: r.shields }])),
      quests: q.quests,
      dayReport: report.data ? { date: report.data.date, xp: report.data.xp, quests_done: report.data.quests_done, line: report.data.line, rings: report.data.rings } : null,
    },
    partner: ((players.data ?? []) as Player[]).find((p) => p.user_id !== session.userId) ?? null,
    boss,
  };
}
