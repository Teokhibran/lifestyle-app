import { recipeIn } from "@/lib/recipes/schema";
import { listRecipes } from "@/lib/recipes/server";
import { HttpError, handle, requireSession } from "@/lib/server/session";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/recipes/[id]">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const [r] = await listRecipes(supabase, userId, { id });
  if (!r) throw new HttpError(404, "Not found");
  return Response.json({ recipe: r });
});

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/recipes/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const p = recipeIn.partial().safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad recipe");
  const { error } = await supabase.from("recipes").update(p.data).eq("id", id);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});

// Archive, not delete: plans and logs may point at it.
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/recipes/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const { error } = await supabase.from("recipes").update({ archived: true }).eq("id", id);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});
