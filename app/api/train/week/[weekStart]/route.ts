import { isIsoDate, todayIn, weekStart } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { loadProgram, trainDays, weekWorkouts } from "@/lib/server/training";

// GET /api/train/week/:weekStart → { days: [{date, planned, state, workouts}], program }
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/train/week/[weekStart]">) => {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  const start = weekStart(raw);
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const [workouts, program] = await Promise.all([weekWorkouts(supabase, userId, start), loadProgram(supabase, userId)]);
  return Response.json({
    days: trainDays(start, todayIn(settings.timezone), settings.schedule ?? {}, workouts),
    program,
  });
});
