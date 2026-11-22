import { describe, expect, it } from "vitest";
import { trimBlueprint, type ChatContext } from "../claude/context";
import { buildSystem } from "../claude/prompts/system";
import { TOOLS } from "../claude/tools";
import { entryFromFood, slugify } from "../food-schema";
import { DEFAULT_SETTINGS, type Settings } from "../settings";
import { dayTotals } from "../totals";

function ctx(over: Partial<ChatContext> = {}): ChatContext {
  const settings = { ...DEFAULT_SETTINGS, id: "s", user_id: "u", rates: {} } as unknown as Settings;
  return {
    userId: "u",
    date: "2026-11-21",
    today: "2026-11-22",
    weekStart: "2026-11-15",
    settings,
    household: { id: "h", weekly_budget: 100, pantry_start: null },
    blueprint: [],
    foods: [],
    entries: [],
    totals: dayTotals([], { base: "USD", rates: {} }),
    spend: { total: 4.45, grocery: 0, out: 4.45, missingRates: [] },
    weighIns: [],
    history: [],
    program: [],
    targets: [],
    workouts: [],
    ...over,
  };
}

describe("trimBlueprint", () => {
  it("keeps rules and prices first and cuts at the word limit", () => {
    const rows = [
      { key: "last_week", body_md: "a ".repeat(50) },
      { key: "rules", body_md: "r ".repeat(10) },
      { key: "stores_prices", body_md: "p ".repeat(30) },
    ];
    const out = trimBlueprint(rows, 25);
    expect(out.map((r) => r.key)).toEqual(["rules", "stores_prices"]);
    expect(out[1].body_md.split(" ").filter((w) => w !== "…").length).toBe(15);
  });
});

describe("buildSystem", () => {
  it("puts budget and targets in the cached part, today's rows in the volatile part", () => {
    const { stable, volatile } = buildSystem(
      ctx({
        entries: [
          { id: "e1", meal: "breakfast", item: "Eggs", qty: 2, unit: "pc", kcal: 140, protein_g: 12, cost: 0.3, source: "home", approx: true } as never,
        ],
      }),
    );
    expect(stable).toContain("Weekly food budget 100 USD");
    expect(stable).toContain("1,900 kcal");
    expect(stable).not.toContain("2026-11-22");
    expect(volatile).toContain("Today is 2026-11-22 (Sunday)");
    expect(volatile).toContain("about 2026-11-21 (Saturday)");
    expect(volatile).toContain("e1 | breakfast | ~Eggs | 2 pc | 140 | 12 | 0.3 | home");
    expect(volatile).toContain("Food spend so far 4.45 of 100 USD");
  });
  it("stable part does not depend on the date (so the cache survives across days)", () => {
    expect(buildSystem(ctx({ date: "2026-11-01", today: "2026-11-02" })).stable).toBe(buildSystem(ctx()).stable);
  });
});

describe("tools", () => {
  it("has the logging tools with object schemas", () => {
    expect(TOOLS.map((t) => t.name)).toEqual([
      "log_food",
      "update_entry",
      "delete_entry",
      "log_weight",
      "log_grocery",
      "save_price_notes",
      "save_food",
      "log_workout",
      "get_history",
      "ask_user",
    ]);
    for (const t of TOOLS) expect(t.input_schema.type).toBe("object");
  });
});

describe("saved foods", () => {
  it("slugifies names", () => {
    expect(slugify("Greek yogurt, plain (Aldi)")).toBe("greek-yogurt-plain-aldi");
  });
  it("quick-add scales per-serving numbers and keeps unknowns null", () => {
    const food = {
      id: "f1",
      name: "Whey",
      serving: "1 scoop (31 g)",
      cost: 0.82,
      currency: "USD",
      source_default: "home",
      kcal: 120,
      protein_g: 24,
      fiber_g: null,
    };
    const row = entryFromFood(food, 1.5);
    expect(row).toMatchObject({ item: "Whey", qty: 1.5, unit: "serving", kcal: 180, protein_g: 36, fiber_g: null, cost: 1.23, food_id: "f1" });
    expect(row.notes).toBe("1.5 x 1 scoop (31 g)");
  });
});
