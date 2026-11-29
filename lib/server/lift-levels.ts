// Lift level per program exercise ("Bench Lv 4") from the person's own sets (RLS).
import { liftLevel, topSet, type Top } from "@/lib/game/lifts";
import type { Session } from "./session";

export async function liftLevels(db: Session["supabase"], userId: string): Promise<Map<string, number>> {
  const { data } = await db
    .from("workout_sets")
    .select("exercise_id, weight, reps, is_warmup, workout_id, workouts!inner(date, status), exercises(assisted)")
    .eq("user_id", userId)
    .eq("workouts.status", "done")
    .not("exercise_id", "is", null);
  type R = { exercise_id: string; weight: number | null; reps: number | null; is_warmup: boolean; workout_id: string; workouts: { date: string }; exercises: { assisted: boolean } | null };
  const byEx = new Map<string, { assisted: boolean; sessions: Map<string, { date: string; sets: R[] }> }>();
  for (const r of (data ?? []) as unknown as R[]) {
    const e = byEx.get(r.exercise_id) ?? { assisted: !!r.exercises?.assisted, sessions: new Map() };
    const s = e.sessions.get(r.workout_id) ?? { date: r.workouts.date, sets: [] };
    s.sets.push(r);
    e.sessions.set(r.workout_id, s);
    byEx.set(r.exercise_id, e);
  }
  const out = new Map<string, number>();
  for (const [id, e] of byEx) {
    const tops = [...e.sessions.values()]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((s) => topSet(s.sets, e.assisted))
      .filter(Boolean) as Top[];
    out.set(id, liftLevel(tops, e.assisted));
  }
  return out;
}
