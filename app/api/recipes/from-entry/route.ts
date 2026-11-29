import { z } from "zod";
import { todayIn } from "@/lib/dates";
import { afterWrite } from "@/lib/game/engine";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ entry_id: z.string().uuid() }).strict();
const NUM = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "sat_fat_g", "sodium_mg"] as const;

// POST /api/recipes/from-entry { entry_id } → "Save as recipe" from a home-cooked meal row (numbers from the row, no Claude).
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const { data: e } = await supabase.from("entries").select("*").eq("id", p.data.entry_id).eq("user_id", userId).maybeSingle();
  if (!e) throw new HttpError(404, "No such row");
  const per: Record<string, number | string | null> = { currency: e.currency ?? "USD", cost: e.cost };
  for (const k of NUM) per[k] = e[k];
  const { data, error } = await supabase
    .from("recipes")
    .insert({
      added_by: userId,
      title: e.item,
      source_type: "log",
      servings: 1,
      ingredients: e.notes ? [{ name: e.item.toLowerCase(), grams: null, qty_text: e.notes, approx: true }] : [],
      steps: [],
      per_serving: per,
      changes: ["Saved from a logged meal; numbers are that row's. Add ingredients and steps when you like."],
    })
    .select("id")
    .single();
  if (error) throw new HttpError(400, error.message);
  const { settings } = await getSettings(supabase);
  const game = await afterWrite(userId, { extra: [{ kind: "recipe_saved", refId: data.id, date: todayIn(settings.timezone), refTable: "recipes" }] });
  return Response.json({ id: data.id, game });
});
