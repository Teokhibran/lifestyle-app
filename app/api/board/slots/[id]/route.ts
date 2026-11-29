import { z } from "zod";
import { rebuildGroceries } from "@/lib/plan/server";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const patch = z.object({ servings: z.number().positive().max(10).optional(), locked: z.boolean().optional(), label: z.string().max(80).nullable().optional(), recipe_id: z.string().uuid().optional() }).strict();

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/board/slots/[id]">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const p = patch.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const { data, error } = await supabase.from("meal_plan_slots").update(p.data).eq("id", id).select("*").single();
  if (error) throw new HttpError(400, error.message);
  if (p.data.servings || p.data.recipe_id) await rebuildGroceries(supabase, userId, data.week_start);
  return Response.json({ slot: data });
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/board/slots/[id]">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase.from("meal_plan_slots").delete().eq("id", id).select("week_start").maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (data) await rebuildGroceries(supabase, userId, data.week_start);
  return Response.json({ ok: true });
});
