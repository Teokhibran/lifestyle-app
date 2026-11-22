import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { SESSION_KINDS } from "@/lib/workout-schema";

const patch = z
  .object({
    status: z.enum(["done", "skipped", "moved"]),
    session_type: z.enum(SESSION_KINDS),
    notes: z.string().trim().max(2000).nullable(),
    duration_min: z.number().int().min(0).max(600).nullable(),
  })
  .partial()
  .strict();

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/workouts/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const parsed = patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { data, error } = await supabase.from("workouts").update(parsed.data).eq("id", id).select("*").maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (!data) throw new HttpError(404, "Not found");
  return Response.json({ workout: data });
});

// Deletes the session, its sets and the numbers it produced (cascade).
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/workouts/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const { data, error } = await supabase.from("workouts").delete().eq("id", id).select("id").maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (!data) throw new HttpError(404, "Not found");
  return Response.json({ deleted: id });
});
