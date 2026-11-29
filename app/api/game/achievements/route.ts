import { handle, requireSession } from "@/lib/server/session";

// GET /api/game/achievements → all badges with unlocked_at for this person.
export const GET = handle(async () => {
  const { supabase, userId } = await requireSession();
  const [{ data: all }, { data: mine }] = await Promise.all([
    supabase.from("achievements").select("key, title, description, hint, icon, xp, coins").order("position"),
    supabase.from("user_achievements").select("achievement_key, unlocked_at").eq("user_id", userId),
  ]);
  const got = new Map((mine ?? []).map((m) => [m.achievement_key, m.unlocked_at]));
  return Response.json({ achievements: (all ?? []).map((a) => ({ ...a, unlocked_at: got.get(a.key) ?? null })) });
});
