import { foodPatch } from "@/lib/food-schema";
import { HttpError, handle, requireSession } from "@/lib/server/session";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/foods/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const parsed = foodPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { data, error } = await supabase.from("foods").update(parsed.data).eq("id", id).select("*").maybeSingle();
  if (error) throw new HttpError(error.code === "23505" ? 409 : 400, error.code === "23505" ? "That slug is taken" : error.message);
  if (!data) throw new HttpError(404, "Not found");
  return Response.json({ food: data });
});

// Rows that used this food keep their numbers; their food_id is cleared by the foreign key.
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/foods/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const { data, error } = await supabase.from("foods").delete().eq("id", id).select("id").maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (!data) throw new HttpError(404, "Not found");
  return Response.json({ deleted: id });
});
