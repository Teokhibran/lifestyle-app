import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ rating: z.number().int().min(1).max(5).nullable().optional(), is_favourite: z.boolean().optional(), my_version: z.record(z.string(), z.unknown()).nullable().optional() }).strict();

// PUT /api/recipes/:id/rating → personal rating, favourite, saved swaps.
export const PUT = handle(async (req: Request, ctx: RouteContext<"/api/recipes/[id]/rating">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad rating");
  const { error } = await supabase.from("recipe_ratings").upsert({ recipe_id: id, user_id: userId, ...p.data }, { onConflict: "recipe_id,user_id" });
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});
