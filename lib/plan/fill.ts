// Fill my week (docs/11): plain code, no Claude. Deterministic for a given seed; Reshuffle uses another seed.
export const SLOTS = ["breakfast", "lunch", "dinner", "snack"] as const;
export type SlotName = (typeof SLOTS)[number];
const SHARE: Record<SlotName, number> = { breakfast: 0.27, lunch: 0.33, dinner: 0.32, snack: 0.08 };

export type PlanRecipe = { id: string; title: string; servings: number; tags: string[]; kcal: number | null; protein: number | null; cost: number | null; rating: number | null; pantryHits?: number };
export type PlanDay = { date: string; kcal: number; protein: number; cookDay: boolean };
export type ExistingSlot = { date: string; slot: SlotName; locked: boolean; kcal: number | null; protein: number | null; cost?: number | null; kind: string; recipe_id?: string | null };
export type Leftover = { id: string; recipe_id: string | null; label: string; portions_left: number };
export type NewSlot = { date: string; slot: SlotName; kind: "recipe" | "leftover"; recipe_id: string; servings: number; leftover_id?: string; batch?: string };
export type NewBatch = { key: string; recipe_id: string; cook_date: string; portions: number };

const SERVINGS = [0.5, 1, 1.5, 2];

/** Small deterministic pseudo-random in [0, 1) from a string. */
export function rand(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

const isBreakfast = (r: PlanRecipe) => r.tags.includes("breakfast");
const isBatch = (r: PlanRecipe) => r.tags.includes("batch") || r.servings >= 3;
function suits(r: PlanRecipe, slot: SlotName): boolean {
  if (slot === "breakfast") return isBreakfast(r);
  if (slot === "snack") return r.tags.includes("snack") || (r.kcal ?? 999) <= 320;
  return !isBreakfast(r) || r.tags.includes("lunch") || r.tags.includes("dinner");
}

export function fillWeek(o: {
  days: PlanDay[];
  existing: ExistingSlot[];
  recipes: PlanRecipe[];
  leftovers: Leftover[];
  seed: number;
  budget?: number | null; // this person's share for recipe groceries this week
  slots?: readonly SlotName[];
}): { slots: NewSlot[]; batches: NewBatch[] } {
  const recipes = o.recipes.filter((r) => r.kcal != null && r.protein != null && r.kcal > 0);
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const left = o.leftovers.map((l) => ({ ...l }));
  const batches: Array<NewBatch & { remaining: number }> = [];
  const out: NewSlot[] = [];
  const slotNames = o.slots ?? SLOTS;
  const dinnerLog: string[] = [];

  for (const day of o.days) {
    const taken = o.existing.filter((s) => s.date === day.date);
    let kcal = taken.reduce((a, s) => a + (s.kcal ?? 0), 0);
    let protein = taken.reduce((a, s) => a + (s.protein ?? 0), 0);
    const freeFoodDay = taken.some((s) => s.kind === "free_food" || s.kind === "eat_out");
    const open = slotNames.filter((n) => !taken.some((s) => s.slot === n));
    let shareLeft = open.reduce((a, n) => a + SHARE[n], 0);

    for (const slot of open) {
      const part = SHARE[slot] / shareLeft;
      shareLeft -= SHARE[slot];
      const wantK = Math.max(0, (day.kcal - kcal) * part);
      const wantP = Math.max(0, (day.protein - protein) * part);
      const score = (k: number, p: number) => -Math.abs(k - wantK) / Math.max(150, wantK) - (1.6 * Math.max(0, wantP - p)) / Math.max(10, wantP);

      type Pick = { s: number; slot: NewSlot; k: number; p: number; batchNew?: NewBatch & { remaining: number }; batchUse?: NewBatch & { remaining: number }; left?: (typeof left)[number] };
      let best: Pick | null = null;
      const consider = (c: Pick) => {
        if (!best || c.s > best.s) best = c;
      };

      if (slot !== "breakfast" && slot !== "snack") {
        // Leftovers first, then portions of a batch already planned this week.
        for (const l of left) {
          const r = l.recipe_id ? byId.get(l.recipe_id) : null;
          if (!r || l.portions_left < 1) continue;
          consider({ s: score(r.kcal!, r.protein!) + 0.8, k: r.kcal!, p: r.protein!, left: l, slot: { date: day.date, slot, kind: "leftover", recipe_id: r.id, servings: 1, leftover_id: l.id } });
        }
        for (const b of batches) {
          const r = byId.get(b.recipe_id)!;
          if (b.remaining < 1 || b.cook_date > day.date) continue;
          consider({ s: score(r.kcal!, r.protein!) + 0.6, k: r.kcal!, p: r.protein!, batchUse: b, slot: { date: day.date, slot, kind: "recipe", recipe_id: r.id, servings: 1, batch: b.key } });
        }
      }
      for (const r of recipes) {
        if (!suits(r, slot)) continue;
        const repeat = slot === "dinner" && dinnerLog.slice(-2).filter((x) => x === r.id).length >= 2;
        for (const sv of SERVINGS) {
          const k = r.kcal! * sv;
          const p = r.protein! * sv;
          let s = score(k, p);
          if ((r.rating ?? 0) >= 4) s += 0.25;
          s += Math.min(0.3, (r.pantryHits ?? 0) * 0.1);
          if (freeFoodDay && slot === "dinner") s += (p / Math.max(1, k)) * 2; // lean protein dinner on event days
          if (repeat) s -= 1.5;
          s += (rand(`${o.seed}|${day.date}|${slot}|${r.id}`) - 0.5) * 0.3;
          const batchable = (slot === "lunch" || slot === "dinner") && isBatch(r) && sv === 1 && day.cookDay;
          if (batchable) s += 0.2;
          const key = `${r.id}@${day.date}`;
          consider({
            s,
            k,
            p,
            slot: { date: day.date, slot, kind: "recipe", recipe_id: r.id, servings: sv, ...(batchable ? { batch: key } : {}) },
            ...(batchable ? { batchNew: { key, recipe_id: r.id, cook_date: day.date, portions: Math.min(4, Math.max(2, Math.round(r.servings))), remaining: Math.min(4, Math.max(2, Math.round(r.servings))) - 1 } } : {}),
          });
        }
      }
      const b = best as Pick | null;
      if (!b) continue;
      out.push(b.slot);
      kcal += b.k;
      protein += b.p;
      if (b.left) b.left.portions_left -= 1;
      if (b.batchUse) b.batchUse.remaining -= 1;
      if (b.batchNew) batches.push(b.batchNew);
      if (slot === "dinner") dinnerLog.push(b.slot.recipe_id);
    }
  }

  // Over budget → swap the costliest single-day recipe slots for cheaper ones with similar protein.
  if (o.budget != null) {
    const cost = () =>
      out.reduce((a, s) => (s.kind === "recipe" && !s.batch ? a + (byId.get(s.recipe_id)?.cost ?? 0) * s.servings : a), 0) +
      batches.reduce((a, bt) => a + (byId.get(bt.recipe_id)?.cost ?? 0) * bt.portions, 0);
    for (let i = 0; i < 6 && cost() > o.budget; i++) {
      const cand = out
        .filter((s) => s.kind === "recipe" && !s.batch)
        .sort((a, b) => (byId.get(b.recipe_id)?.cost ?? 0) * b.servings - (byId.get(a.recipe_id)?.cost ?? 0) * a.servings)[0];
      if (!cand) break;
      const cur = byId.get(cand.recipe_id)!;
      const swap = cheaperSwap(cur, recipes, cand.slot);
      if (!swap) break;
      cand.recipe_id = swap.id;
    }
  }
  return { slots: out, batches: batches.map(({ remaining, ...b }) => (void remaining, b)) };
}

/** A cheaper recipe for the same kind of slot with protein within 10 g (docs/11 Cheaper swaps). */
export function cheaperSwap(cur: PlanRecipe, recipes: PlanRecipe[], slot: SlotName): PlanRecipe | null {
  const c = cur.cost ?? 0;
  return (
    recipes
      .filter((r) => r.id !== cur.id && suits(r, slot) && r.cost != null && r.cost < c && r.protein != null && Math.abs(r.protein - (cur.protein ?? 0)) <= 10)
      .sort((a, b) => (a.cost ?? 0) - (b.cost ?? 0))[0] ?? null
  );
}

/** Planned kcal/protein per day (recipes × servings, estimates for fixed cards). */
export function dayTotals(slots: Array<{ date: string; kcal: number | null; protein: number | null }>): Record<string, { kcal: number; protein: number }> {
  const out: Record<string, { kcal: number; protein: number }> = {};
  for (const s of slots) {
    const d = (out[s.date] ??= { kcal: 0, protein: 0 });
    d.kcal += s.kcal ?? 0;
    d.protein += s.protein ?? 0;
  }
  return out;
}
