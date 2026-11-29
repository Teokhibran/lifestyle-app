import { describe, expect, it } from "vitest";
import { cheaperSwap, dayTotals, fillWeek, type PlanDay, type PlanRecipe } from "../plan/fill";
import { buildList } from "../plan/groceries";

const R: PlanRecipe[] = [
  { id: "scramble", title: "Egg scramble", servings: 1, tags: ["breakfast"], kcal: 520, protein: 35, cost: 2, rating: 5 },
  { id: "bowl", title: "Whey mung bowl", servings: 1, tags: ["breakfast"], kcal: 680, protein: 58, cost: 2.6, rating: 4 },
  { id: "chili", title: "Chicken bean chili", servings: 4, tags: ["dinner", "batch"], kcal: 615, protein: 53, cost: 2.45, rating: 5 },
  { id: "sp-bowl", title: "Chicken sweet potato bowl", servings: 1, tags: ["lunch"], kcal: 640, protein: 53, cost: 2.65, rating: 4 },
  { id: "wraps", title: "Chicken wraps", servings: 2, tags: ["lunch"], kcal: 560, protein: 45, cost: 2.2, rating: 3 },
  { id: "burger", title: "Burger bowl", servings: 2, tags: ["dinner"], kcal: 700, protein: 50, cost: 3.4, rating: 3 },
  { id: "yogurt", title: "Greek yogurt + honey", servings: 1, tags: ["snack"], kcal: 135, protein: 20, cost: 1.2, rating: 4 },
  { id: "eggwhite", title: "Egg white scramble", servings: 1, tags: ["breakfast"], kcal: 300, protein: 40, cost: 1.8, rating: 3 },
  { id: "nonum", title: "Fritters", servings: 4, tags: ["batch"], kcal: null, protein: null, cost: null, rating: null },
];
const week = ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"];
const days: PlanDay[] = week.map((d, i) => ({ date: d, kcal: 1900, protein: 140, cookDay: i === 0 || i === 3 }));

function totals(res: ReturnType<typeof fillWeek>, recipes = R) {
  const by = new Map(recipes.map((r) => [r.id, r]));
  return dayTotals(res.slots.map((s) => ({ date: s.date, kcal: by.get(s.recipe_id)!.kcal! * s.servings, protein: by.get(s.recipe_id)!.protein! * s.servings })));
}

describe("Fill my week", () => {
  it("puts every day in the kcal range with protein within 15 g", () => {
    const res = fillWeek({ days, existing: [], recipes: R, leftovers: [], seed: 1 });
    const t = totals(res);
    for (const d of week) {
      expect(t[d].kcal).toBeGreaterThanOrEqual(1750);
      expect(t[d].kcal).toBeLessThanOrEqual(2000);
      expect(t[d].protein).toBeGreaterThanOrEqual(125);
    }
    expect(res.slots.every((s) => s.recipe_id !== "nonum")).toBe(true);
  });
  it("is deterministic per seed and changes with another seed", () => {
    const a = fillWeek({ days, existing: [], recipes: R, leftovers: [], seed: 1 });
    const b = fillWeek({ days, existing: [], recipes: R, leftovers: [], seed: 1 });
    const c = fillWeek({ days, existing: [], recipes: R, leftovers: [], seed: 7 });
    expect(a).toEqual(b);
    expect(JSON.stringify(c.slots)).not.toEqual(JSON.stringify(a.slots));
  });
  it("uses leftovers first and keeps locked/filled slots", () => {
    const res = fillWeek({
      days,
      existing: [{ date: week[0], slot: "lunch", locked: true, kcal: 700, protein: 40, kind: "free_food" }],
      recipes: R,
      leftovers: [{ id: "L1", recipe_id: "chili", label: "Chili", portions_left: 2 }],
      seed: 3,
    });
    expect(res.slots.some((s) => s.date === week[0] && s.slot === "lunch")).toBe(false);
    expect(res.slots.filter((s) => s.kind === "leftover")).toHaveLength(2);
    expect(res.slots.find((s) => s.kind === "leftover")!.date).toBe(week[0]);
  });
  it("batches on cook days and doesn't repeat a non-batch dinner 3 days running", () => {
    const res = fillWeek({ days, existing: [], recipes: R, leftovers: [], seed: 1 });
    expect(res.batches.length).toBeGreaterThan(0);
    const dinners = res.slots.filter((s) => s.slot === "dinner" && !s.batch).map((s) => s.recipe_id);
    for (let i = 2; i < dinners.length; i++) expect(dinners[i] === dinners[i - 1] && dinners[i] === dinners[i - 2]).toBe(false);
  });
  it("suggests for one slot on its own (Suggest 3)", () => {
    const res = fillWeek({ days: [{ date: week[2], kcal: 1900, protein: 140, cookDay: false }], existing: [], recipes: R, leftovers: [], seed: 2, slots: ["snack"] });
    expect(res.slots).toHaveLength(1);
    expect(res.slots[0].slot).toBe("snack");
  });
  it("swaps for cheaper recipes when over budget", () => {
    expect(cheaperSwap(R[5], R, "dinner")?.id).toBe("wraps"); // cheapest with protein within 10 g
    const rich = fillWeek({ days, existing: [], recipes: R, leftovers: [], seed: 1 });
    const tight = fillWeek({ days, existing: [], recipes: R, leftovers: [], seed: 1, budget: 30 });
    const cost = (x: typeof rich) => x.slots.reduce((a, s) => a + (s.batch ? 0 : R.find((r) => r.id === s.recipe_id)!.cost! * s.servings), 0);
    expect(cost(tight)).toBeLessThanOrEqual(cost(rich));
  });
});

describe("grocery list", () => {
  const recipes = [
    { id: "chili", title: "Chili", servings: 4, cost_per_serving: 2.45, ingredients: [{ name: "chicken breast", grams: 600, qty_text: "600 g" }, { name: "kidney beans", grams: 480, qty_text: "2 cans" }, { name: "spices", grams: null, qty_text: "chili powder" }] },
    { id: "bowl", title: "Bowl", servings: 1, cost_per_serving: 2.65, ingredients: [{ name: "chicken breast", grams: 200, qty_text: "200 g" }, { name: "sweet potato", grams: 250, qty_text: "250 g" }] },
  ];
  it("sums both boards, minus what's at home, rounded to packs", () => {
    const { items, total } = buildList({
      planned: [
        { recipe_id: "chili", servings: 4, who: "batch" },
        { recipe_id: "bowl", servings: 2, who: "Teo" },
        { recipe_id: "bowl", servings: 1, who: "Partner" },
      ],
      recipes,
      atHome: ["spices"],
      prices: [{ name: "chicken breast", grams: 453.6, cost: 2.69 }],
    });
    const chicken = items.find((i) => i.name === "chicken breast")!;
    expect(chicken.grams).toBe(1350);
    expect(chicken.from_users.sort()).toEqual(["Partner", "Teo", "batch"]);
    expect(chicken.store).toBe("Aldi");
    expect(items.find((i) => i.name === "spices")).toBeUndefined();
    expect(items.find((i) => i.name === "sweet potato")!.grams).toBe(900);
    expect(total).toBeGreaterThan(0);
  });
  it("prices from the recipe cost without counting servings twice", () => {
    const { total } = buildList({ planned: [{ recipe_id: "bowl", servings: 7, who: "Teo" }], recipes, atHome: [], prices: [] });
    // 7 bowls at $2.65 = $18.55 of ingredients; pack rounding can only add a little.
    expect(total).toBeGreaterThanOrEqual(18.5);
    expect(total).toBeLessThan(24);
  });
  it("keeps ticks from the previous list", () => {
    const first = buildList({ planned: [{ recipe_id: "bowl", servings: 1, who: "Teo" }], recipes, atHome: [], prices: [] });
    first.items[0].checked = true;
    const again = buildList({ planned: [{ recipe_id: "bowl", servings: 2, who: "Teo" }], recipes, atHome: [], prices: [], previous: first.items });
    expect(again.items.find((i) => i.name === first.items[0].name)!.checked).toBe(true);
  });
});
