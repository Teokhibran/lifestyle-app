import { isIsoDate, todayIn, weekStart } from "@/lib/dates";
import { bossFor } from "@/lib/game/boss-server";
import { getSettings } from "@/lib/server/data";
import { handle, requireSession } from "@/lib/server/session";

// GET /api/game/boss?week= → the household boss for that week (counts only, never food or weight).
export const GET = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const w = new URL(req.url).searchParams.get("week");
  const week = weekStart(w && isIsoDate(w) ? w : todayIn(settings.timezone));
  const [boss, players, xp] = await Promise.all([
    bossFor(userId, week),
    supabase.rpc("household_players", { p_week: week }),
    supabase.from("xp_events").select("xp").eq("user_id", userId).gte("date", week).lte("date", new Date(new Date(`${week}T12:00:00Z`).getTime() + 6 * 864e5).toISOString().slice(0, 10)),
  ]);
  const names = Object.fromEntries(((players.data ?? []) as Array<{ user_id: string; display_name: string }>).map((p) => [p.user_id, p.display_name]));
  return Response.json({
    boss: boss && { ...boss, by_user: Object.fromEntries(Object.entries(boss.by_user).map(([id, v]) => [id === userId ? "me" : "partner", { ...v, name: id === userId ? "You" : (names[id] ?? "Partner") }])) },
    weekXp: (xp.data ?? []).reduce((a, r) => a + r.xp, 0),
  });
});
