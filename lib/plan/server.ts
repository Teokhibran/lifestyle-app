// Plan board (docs/11) as the signed-in person: their board, the household's batches, leftovers, pantry
// and one grocery list fed by both boards.
import "server-only";
import { addDays, todayIn, weekDays, weekdayKey } from "@/lib/dates";
import { afterWrite, type GameDelta } from "@/lib/game/engine";
import { logRecipe } from "@/lib/recipes/eat";
import { servingGrams } from "@/lib/recipes/nutrition";
import type { RecipeRow } from "@/lib/recipes/server";
import { getSettings, nextSeq } from "@/lib/server/data";
import type { Session } from "@/lib/server/session";
import { fillWeek, type ExistingSlot, type PlanRecipe, type SlotName } from "./fill";
import { buildList, type GroceryItem } from "./groceries";

type Db = Session["supabase"];
export type Slot = {
  id: string;
  date: string;
  slot: SlotName;
  position: number;
  kind: "recipe" | "free_food" | "eat_out" | "leftover" | "custom";
  recipe_id: string | null;
  servings: number;
  batch_id: string | null;
  leftover_id: string | null;
  label: string | null;
  est: { kcal?: number | null; protein_g?: number | null; cost?: number | null };
  locked: boolean;
  eaten_entry_id: string | null;
};
export type BoardRecipe = Pick<RecipeRow, "id" | "title" | "servings" | "tags" | "per_serving" | "photo_url" | "numbers_pending" | "times_cooked"> & { rating: number | null };
export type Leftover = { id: string; recipe_id: string | null; label: string; portions_left: number; cooked_on: string };
export type Batch = { id: string; recipe_id: string | null; cook_date: string | null; portions_planned: number; portions_made: number | null };

const num = (v: unknown) => (typeof v === "number" ? v : null);

export function slotNumbers(s: Pick<Slot, "kind" | "recipe_id" | "servings" | "est">, recipes: Map<string, BoardRecipe>): { kcal: number | null; protein: number | null; cost: number | null } {
  if ((s.kind === "recipe" || s.kind === "leftover") && s.recipe_id) {
    const ps = recipes.get(s.recipe_id)?.per_serving ?? {};
    const k = num(ps.kcal);
    const p = num(ps.protein_g);
    const c = num(ps.cost);
    // A leftover portion is already paid for (the batch's groceries).
    return { kcal: k == null ? null : k * s.servings, protein: p == null ? null : p * s.servings, cost: s.kind === "leftover" || c == null ? (s.kind === "leftover" ? 0 : null) : c * s.servings };
  }
  return { kcal: num(s.est?.kcal), protein: num(s.est?.protein_g), cost: num(s.est?.cost) };
}

export async function loadBoard(db: Db, userId: string, week: string) {
  const [slots, recipes, ratings, batches, leftovers, list, pantry] = await Promise.all([
    db.from("meal_plan_slots").select("*").eq("user_id", userId).eq("week_start", week).order("date").order("position"),
    db.from("recipes").select("id, title, servings, tags, per_serving, photo_url, numbers_pending, times_cooked, ingredients").eq("archived", false),
    db.from("recipe_ratings").select("recipe_id, rating, is_favourite").eq("user_id", userId),
    db.from("cook_batches").select("id, recipe_id, cook_date, portions_planned, portions_made").eq("week_start", week),
    db.from("leftovers").select("id, recipe_id, label, portions_left, cooked_on").gt("portions_left", 0).order("cooked_on"),
    db.from("grocery_lists").select("*").eq("week_start", week).maybeSingle(),
    db.from("pantry_items").select("name, state"),
  ]);
  const rate = new Map((ratings.data ?? []).map((r) => [r.recipe_id, r]));
  const rows = (recipes.data ?? []).map((r) => ({ ...r, rating: rate.get(r.id)?.rating ?? (rate.get(r.id)?.is_favourite ? 4 : null) })) as Array<BoardRecipe & { ingredients: RecipeRow["ingredients"] }>;
  return {
    slots: (slots.data ?? []) as Slot[],
    recipes: rows,
    batches: (batches.data ?? []) as Batch[],
    leftovers: (leftovers.data ?? []) as Leftover[],
    grocery: list.data as { id: string; items: GroceryItem[]; total: number | null; budget: number | null; locked_at: string | null } | null,
    pantry: (pantry.data ?? []) as Array<{ name: string; state: string }>,
  };
}

/** Fill my week (code). Reshuffle first clears unlocked, uneaten recipe/leftover slots and uses a new seed. */
export async function fillBoard(db: Db, userId: string, week: string, o: { reshuffle?: boolean; seed?: number } = {}) {
  const { settings, household } = await getSettings(db);
  if (o.reshuffle) {
    await db.from("meal_plan_slots").delete().eq("user_id", userId).eq("week_start", week).eq("locked", false).is("eaten_entry_id", null).in("kind", ["recipe", "leftover"]);
  }
  const b = await loadBoard(db, userId, week);
  const byId = new Map(b.recipes.map((r) => [r.id, r]));
  const today = todayIn(settings.timezone);
  const days = weekDays(week)
    .filter((d) => d >= today)
    .map((d) => ({ date: d, kcal: settings.kcal ?? 1900, protein: settings.protein_g ?? 140, cookDay: (settings.cook_days ?? []).includes(weekdayKey(d)) }));
  const existing: ExistingSlot[] = b.slots.map((s) => ({ date: s.date, slot: s.slot, locked: s.locked, kind: s.kind, recipe_id: s.recipe_id, ...slotNumbers(s, byId) }));
  const pantryNames = b.pantry.filter((p) => p.state === "full" || p.state === "some").map((p) => p.name.toLowerCase());
  const recipes: PlanRecipe[] = b.recipes.map((r) => ({
    id: r.id,
    title: r.title,
    servings: r.servings,
    tags: r.tags,
    kcal: num(r.per_serving?.kcal),
    protein: num(r.per_serving?.protein_g),
    cost: num(r.per_serving?.cost),
    rating: r.rating,
    pantryHits: r.ingredients.filter((i) => pantryNames.some((p) => i.name.includes(p))).length,
  }));
  const { count } = await db.from("household_members").select("user_id", { count: "exact", head: true });
  const budget = household.weekly_budget ? household.weekly_budget / Math.max(1, count ?? 1) : null;
  const res = fillWeek({ days, existing, recipes, leftovers: b.leftovers, seed: o.seed ?? 1, budget });

  const batchIds = new Map<string, string>();
  for (const bt of res.batches) {
    const { data } = await db.from("cook_batches").insert({ week_start: week, recipe_id: bt.recipe_id, cook_date: bt.cook_date, portions_planned: bt.portions }).select("id").single();
    if (data) batchIds.set(bt.key, data.id);
  }
  if (res.slots.length) {
    const { error } = await db.from("meal_plan_slots").insert(
      res.slots.map((s) => ({
        user_id: userId,
        week_start: week,
        date: s.date,
        slot: s.slot,
        kind: s.kind,
        recipe_id: s.recipe_id,
        servings: s.servings,
        leftover_id: s.leftover_id ?? null,
        batch_id: s.batch ? (batchIds.get(s.batch) ?? null) : null,
      })),
    );
    if (error) throw new Error(error.message);
  }
  // Batches with no slots left (after a reshuffle) are dropped.
  const { data: used } = await db.from("meal_plan_slots").select("batch_id").eq("week_start", week).not("batch_id", "is", null);
  const keep = new Set((used ?? []).map((u) => u.batch_id));
  for (const bt of b.batches) if (!keep.has(bt.id) && !bt.portions_made) await db.from("cook_batches").delete().eq("id", bt.id);
  await rebuildGroceries(db, userId, week);
  return res.slots.length;
}

/** Recomputes the household list for the week from both boards, keeping ticks. */
export async function rebuildGroceries(db: Db, userId: string, week: string) {
  const { household } = await getSettings(db);
  const [planned, recipes, pantry, foods, prev] = await Promise.all([
    db.rpc("household_plan_recipes", { p_week: week }),
    db.from("recipes").select("id, title, servings, ingredients, per_serving"),
    db.from("pantry_items").select("name, state"),
    db.from("foods").select("name, aliases, serving, cost").eq("user_id", userId).not("cost", "is", null),
    db.from("grocery_lists").select("items").eq("week_start", week).maybeSingle(),
  ]);
  const list = buildList({
    planned: ((planned.data ?? []) as Array<{ display_name: string; recipe_id: string; servings: number }>).map((p) => ({ recipe_id: p.recipe_id, servings: Number(p.servings), who: p.display_name })),
    recipes: (recipes.data ?? []).map((r) => ({ id: r.id, title: r.title, servings: Number(r.servings), ingredients: r.ingredients ?? [], cost_per_serving: num(r.per_serving?.cost) })),
    atHome: (pantry.data ?? []).filter((p) => p.state === "full" || p.state === "some").map((p) => p.name),
    prices: (foods.data ?? []).flatMap((f) => {
      const g = servingGrams(f.serving);
      return g ? [{ name: f.name, aliases: f.aliases ?? [], grams: g, cost: Number(f.cost) }] : [];
    }),
    previous: (prev.data?.items ?? []) as GroceryItem[],
  });
  await db.from("grocery_lists").upsert({ week_start: week, items: list.items, total: list.total, budget: household.weekly_budget }, { onConflict: "household_id,week_start" });
  return list;
}

/** "Ate it": logs the planned meal for the person who tapped (no Claude), takes a leftover portion, pays XP. */
export async function ateIt(db: Db, userId: string, slotId: string, servings?: number): Promise<{ entryId: string; game: GameDelta | null }> {
  const { settings } = await getSettings(db);
  const { data: s } = await db.from("meal_plan_slots").select("*").eq("id", slotId).single();
  if (!s) throw new Error("No such slot");
  if (s.eaten_entry_id) return { entryId: s.eaten_entry_id, game: null };
  const sv = servings ?? Number(s.servings);
  let entryId: string;
  if (s.recipe_id) {
    const { data: r } = await db.from("recipes").select("title, per_serving, numbers_pending").eq("id", s.recipe_id).single();
    const e = await logRecipe(db, userId, r!, { date: s.date, meal: s.slot, servings: sv, currency: settings.currency });
    entryId = e.id;
    // Take one portion: the slot's leftover, else the oldest leftover of that recipe.
    const lo = s.leftover_id
      ? (await db.from("leftovers").select("id, portions_left").eq("id", s.leftover_id).maybeSingle()).data
      : (await db.from("leftovers").select("id, portions_left").eq("recipe_id", s.recipe_id).gt("portions_left", 0).order("cooked_on").limit(1).maybeSingle()).data;
    if (lo) await db.from("leftovers").update({ portions_left: Math.max(0, Number(lo.portions_left) - Math.min(1, sv)) }).eq("id", lo.id);
  } else {
    const est = (s.est ?? {}) as Record<string, number | null>;
    const { data: e, error } = await db
      .from("entries")
      .insert({
        user_id: userId,
        date: s.date,
        seq: await nextSeq(db, userId, s.date),
        meal: s.slot,
        item: s.label ?? (s.kind === "free_food" ? "Free food" : "Meal out"),
        qty: 1,
        unit: "serving",
        source: s.kind === "eat_out" ? "out" : "home",
        kcal: est.kcal ?? null,
        protein_g: est.protein_g ?? null,
        cost: s.kind === "free_food" ? 0 : (est.cost ?? null),
        currency: settings.currency,
        approx: true,
        notes: "from the plan",
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    entryId = e.id;
  }
  await db.from("meal_plan_slots").update({ eaten_entry_id: entryId }).eq("id", slotId);
  const game = await afterWrite(userId, { entryIds: [entryId], extra: [{ kind: "ate_it", refId: slotId, date: s.date, refTable: "meal_plan_slots" }] });
  return { entryId, game };
}

export async function lockWeek(db: Db, userId: string, week: string) {
  const { settings } = await getSettings(db);
  await db.from("meal_plan_slots").update({ locked: true }).eq("user_id", userId).eq("week_start", week);
  const list = await rebuildGroceries(db, userId, week);
  await db.from("grocery_lists").update({ locked_at: new Date().toISOString() }).eq("week_start", week);
  const game = await afterWrite(userId, { extra: [{ kind: "week_locked", refId: `week:${week}`, date: todayIn(settings.timezone), refTable: "meal_plan_slots" }] });
  return { list, game };
}

/** Stock check marks (Start week) → pantry states. */
export async function pantryFromStock(db: Db, marks: Array<{ item: string; state: "gone" | "some" | "untouched" }>) {
  if (!marks.length) return;
  const rows = marks.map((m) => ({ name: m.item.toLowerCase().trim(), state: m.state === "untouched" ? "full" : m.state, source: "stock_check" }));
  await db.from("pantry_items").upsert(rows, { onConflict: "household_id,name" });
}

export const weekOfDays = (week: string) => [0, 1, 2, 3, 4, 5, 6].map((i) => addDays(week, i));
