import { describe, expect, it } from "vitest";
import { NUTRIENT_KEYS, type Entry } from "../entries";
import { groceryTotal, wrapStats } from "../wrap";

function e(p: Partial<Entry>): Entry {
  const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, null]));
  return { meal: "lunch", item: "x", qty: null, date: "2026-11-09", source: "home", approx: false, ...nutrients, ...p } as Entry;
}

describe("wrapStats", () => {
  const base = { prevWeights: [75.1], spend: 4.45, budget: 100, targets: { kcal: 1900, protein_g: 140 }, sessionsDone: 2, sessionsPlanned: 5 };

  it("averages per logged day, not per row, and ignores grocery and weight rows", () => {
    const s = wrapStats({
      ...base,
      entries: [
        e({ date: "2026-11-09", kcal: 1000, protein_g: 70 }),
        e({ date: "2026-11-09", kcal: 1000, protein_g: 70 }),
        e({ date: "2026-11-10", kcal: 1800, protein_g: 130 }),
        e({ date: "2026-11-10", meal: "grocery", kcal: null, cost: 20 }),
        e({ date: "2026-11-14", meal: "weight", qty: 74.4, source: null }),
      ],
    });
    expect(s).toMatchObject({ days_logged: 2, avg_kcal: 1900, avg_protein: 135, weigh_ins: 1, avg_weight_kg: 74.4, prev_avg_weight_kg: 75.1 });
    expect(s).toMatchObject({ spend: 4.45, budget: 100, sessions_done: 2, sessions_planned: 5 });
  });

  it("ranks the lowest vitamins and minerals, skipping ones that are mostly unknown", () => {
    const s = wrapStats({
      ...base,
      entries: [
        e({ date: "2026-11-09", vit_d_mcg: 1.5, calcium_mg: 900, iron_mg: 12, potassium_mg: 1700 }),
        e({ date: "2026-11-10", vit_d_mcg: 1.5, calcium_mg: 900, iron_mg: 12, potassium_mg: 1700, b12_mcg: 0.1 }),
        e({ date: "2026-11-11", vit_d_mcg: 1.5, calcium_mg: 900, iron_mg: 12, potassium_mg: 1700 }),
      ],
    });
    expect(s.low_nutrients.map((n) => n.label)).toEqual(["vitamin D", "potassium", "calcium"]); // B12: 1 of 3 days only
    expect(s.low_nutrients[0]).toMatchObject({ avg: 1.5, need: 15, pct: 10 });
  });

  it("keeps unknown as null", () => {
    const s = wrapStats({ ...base, prevWeights: [], entries: [] });
    expect(s).toMatchObject({ days_logged: 0, avg_kcal: null, avg_weight_kg: null, prev_avg_weight_kg: null, low_nutrients: [] });
  });
});

describe("groceryTotal", () => {
  it("adds known prices and ignores unknown ones", () => {
    expect(groceryTotal([{ est_price: 8.36 }, { est_price: null }, { est_price: 1.67 }])).toBe(10.03);
    expect(groceryTotal([{}])).toBeNull();
  });
});
