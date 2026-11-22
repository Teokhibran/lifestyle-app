import { HttpError, handle, requireSession } from "@/lib/server/session";
import { exercisePatch } from "@/lib/workout-schema";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/exercises/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const parsed = exercisePatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { data, error } = await supabase.from("exercises").update(parsed.data).eq("id", id).select("*").maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (!data) throw new HttpError(404, "Not found");
  return Response.json({ exercise: data });
});

// Logged sets keep their numbers (exercise_id is cleared); this lift's targets are removed with it.
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/exercises/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const { data, error } = await supabase.from("exercises").delete().eq("id", id).select("id").maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (!data) throw new HttpError(404, "Not found");
  return Response.json({ deleted: id });
});
