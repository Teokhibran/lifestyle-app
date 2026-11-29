import { z } from "zod";
import { isIsoDate, weekStart } from "@/lib/dates";
import { rebuildGroceries } from "@/lib/plan/server";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const slotIn = z.object({
  date: z.string().refine(isIsoDate),
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  kind: z.enum(["recipe", "free_food", "eat_out", "leftover", "custom"]),
  recipe_id: z.string().uuid().nullable().optional(),
  servings: z.number().positive().max(10).default(1),
  batch_id: z.string().uuid().nullable().optional(),
  leftover_id: z.string().uuid().nullable().optional(),
  label: z.string().trim().max(80).nullable().optional(),
  est: z.object({ kcal: z.number().nullable().optional(), protein_g: z.number().nullable().optional(), cost: z.number().nullable().optional() }).default({}),
  locked: z.boolean().optional(),
  batchPortions: z.number().int().min(2).max(8).optional(), // "batch": put the recipe on n slots at once
});

// POST /api/board/slots → add a card (recipe, free food, eat out, leftover). With batchPortions, one cook batch
// fills that many slots (the same meal on the following days), and the grocery list buys it once.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const p = slotIn.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, p.error.issues[0]?.message ?? "Bad slot");
  const { batchPortions, ...s } = p.data;
  const week = weekStart(s.date);
  const rows = [{ ...s, user_id: userId, week_start: week }];
  if (batchPortions && s.recipe_id && s.kind === "recipe") {
    const { data: b, error } = await supabase.from("cook_batches").insert({ week_start: week, recipe_id: s.recipe_id, cook_date: s.date, portions_planned: batchPortions }).select("id").single();
    if (error) throw new HttpError(400, error.message);
    rows[0].batch_id = b.id;
    const { data: taken } = await supabase.from("meal_plan_slots").select("date").eq("user_id", userId).eq("week_start", week).eq("slot", s.slot);
    const busy = new Set((taken ?? []).map((t) => t.date));
    for (let i = 1, d = s.date; rows.length < batchPortions && i < 7; i++) {
      d = new Date(new Date(`${s.date}T12:00:00Z`).getTime() + i * 864e5).toISOString().slice(0, 10);
      if (weekStart(d) !== week) break;
      if (!busy.has(d)) rows.push({ ...rows[0], date: d });
    }
  }
  const { data, error } = await supabase.from("meal_plan_slots").insert(rows).select("*");
  if (error) throw new HttpError(400, error.message);
  await rebuildGroceries(supabase, userId, week);
  return Response.json({ slots: data });
});
