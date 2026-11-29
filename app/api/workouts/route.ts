import { afterWrite } from "@/lib/game/engine";
import { logWorkout } from "@/lib/server/training";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { workoutInput } from "@/lib/workout-schema";

// POST /api/workouts → manual log (form) or a skipped/moved session, without Claude.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const parsed = workoutInput.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  if (parsed.data.status === "done" && !parsed.data.sets.some((s) => s.reps != null))
    throw new HttpError(400, "Add at least one set with reps");
  const res = await logWorkout(supabase, userId, parsed.data);
  const game = await afterWrite(userId, { workoutId: res.workout_id });
  return Response.json({ ...res, game });
});
