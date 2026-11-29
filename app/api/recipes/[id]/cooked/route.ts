import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { afterWrite } from "@/lib/game/engine";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ portions_made: z.number().min(0).max(50), batch_id: z.string().uuid().nullable().optional() }).strict();

// POST /api/recipes/:id/cooked { portions_made } → leftovers for the household, cook XP for the cook.
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/recipes/[id]/cooked">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const { data: r, error } = await supabase.from("recipes").select("id, title, times_cooked").eq("id", id).single();
  if (error || !r) throw new HttpError(404, "No such recipe");
  await supabase.from("recipes").update({ times_cooked: r.times_cooked + 1 }).eq("id", id);
  let leftover = null;
  if (p.data.portions_made > 0) {
    const ins = await supabase
      .from("leftovers")
      .insert({ recipe_id: id, label: r.title, portions_left: p.data.portions_made, cooked_on: today, batch_id: p.data.batch_id ?? null })
      .select("*")
      .single();
    if (ins.error) throw new HttpError(400, ins.error.message);
    leftover = ins.data;
    if (p.data.batch_id) await supabase.from("cook_batches").update({ portions_made: p.data.portions_made, cooked_by: userId, cooked_at: new Date().toISOString() }).eq("id", p.data.batch_id);
  }
  const game = await afterWrite(userId, { extra: [{ kind: "cook", refId: id, date: today, refTable: "recipes" }] });
  return Response.json({ leftover, game });
});
