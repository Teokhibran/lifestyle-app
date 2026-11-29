import { isIsoDate, weekStart } from "@/lib/dates";
import { fillWeek } from "@/lib/plan/fill";
import { loadBoard, slotNumbers } from "@/lib/plan/server";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/board/suggest?date=&slot= → top 3 cookbook recipes that fit that day's gap (code ranking).
export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  const date = u.searchParams.get("date") ?? "";
  const slot = u.searchParams.get("slot") as "breakfast" | "lunch" | "dinner" | "snack";
  if (!isIsoDate(date) || !["breakfast", "lunch", "dinner", "snack"].includes(slot)) throw new HttpError(400, "Bad query");
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const b = await loadBoard(supabase, userId, weekStart(date));
  const byId = new Map(b.recipes.map((r) => [r.id, r]));
  const existing = b.slots.filter((s) => s.date === date && s.slot !== slot).map((s) => ({ date, slot: s.slot, locked: true, kind: s.kind, ...slotNumbers(s, byId) }));
  const recipes = b.recipes.map((r) => ({ id: r.id, title: r.title, servings: r.servings, tags: r.tags, kcal: Number(r.per_serving?.kcal) || null, protein: Number(r.per_serving?.protein_g) || null, cost: Number(r.per_serving?.cost) || null, rating: r.rating }));
  const seen = new Set<string>();
  const out = [];
  for (let seed = 1; seed < 40 && out.length < 3; seed++) {
    const res = fillWeek({ days: [{ date, kcal: settings.kcal ?? 1900, protein: settings.protein_g ?? 140, cookDay: false }], existing, recipes, leftovers: [], seed, slots: [slot] });
    const s = res.slots[0];
    if (s && !seen.has(s.recipe_id)) {
      seen.add(s.recipe_id);
      out.push({ recipe_id: s.recipe_id, servings: s.servings, title: byId.get(s.recipe_id)?.title });
    }
  }
  return Response.json({ options: out });
});
