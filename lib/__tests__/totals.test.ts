import { describe, expect, it } from "vitest";
import { NUTRIENT_KEYS, type EntryFields } from "../entries";
import { dayTotals, pantry, toBase, weekSpend, weekWeightAvg } from "../totals";

function row(p: Partial<EntryFields>): EntryFields {
  const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, null]));
  return {
    legacy_id: null,
    date: "2026-11-09",
    meal: "lunch",
    item: "x",
    qty: null,
    unit: null,
    source: "home",
    cost: null,
    currency: "USD",
    notes: null,
    approx: false,
    ...nutrients,
    ...p,
  } as EntryFields;
}

describe("dayTotals", () => {
  it("ignores grocery and weight rows", () => {
    const t = dayTotals([
      row({ kcal: 300, protein_g: 20, cost: 1 }),
      row({ meal: "grocery", source: "grocery", cost: 45.89, kcal: 999 }),
      row({ meal: "weight", source: null, qty: 74.4, kcal: 999 }),
    ]);
    expect(t.rows).toBe(1);
    expect(t.kcal).toBe(300);
    expect(t.cost).toBe(1);
  });

  it("does not turn nulls into 0", () => {
    const t = dayTotals([row({ kcal: 100, fiber_g: null }), row({ kcal: 50, fiber_g: 3 })]);
    expect(t.kcal).toBe(150);
    expect(t.fiber_g).toBe(3);
    expect(t.missing.fiber_g).toBe(1);
    expect(t.carbs_g).toBeNull();
    expect(t.missing.carbs_g).toBe(2);
  });

  it("keeps a literal 0", () => {
    const t = dayTotals([row({ fiber_g: 0 })]);
    expect(t.fiber_g).toBe(0);
    expect(t.missing.fiber_g).toBeUndefined();
  });

  it("is null everywhere for an empty day", () => {
    const t = dayTotals([]);
    expect(t.kcal).toBeNull();
    expect(t.cost).toBeNull();
    expect(t.rows).toBe(0);
  });

  it("converts cost to the base currency", () => {
    const t = dayTotals([row({ cost: 10, currency: "EUR" }), row({ cost: 1 })], {
      base: "USD",
      rates: { EUR: 1.08 },
    });
    expect(t.cost).toBe(11.8);
  });
});

describe("weekSpend", () => {
  it("includes grocery rows and food bought out, not home food", () => {
    const s = weekSpend(
      [
        row({ meal: "grocery", source: "grocery", cost: 20.53 }),
        row({ source: "out", cost: 4.45 }),
        row({ source: "out", cost: 0 }),
        row({ source: "out", cost: null }),
        row({ source: "home", cost: 1.1 }),
        row({ meal: "weight", source: null, qty: 74 }),
      ],
      {},
      "USD",
    );
    expect(s).toEqual({ total: 24.98, grocery: 20.53, out: 4.45, missingRates: [] });
  });

  it("converts currencies and reports missing rates", () => {
    const s = weekSpend(
      [
        row({ meal: "grocery", source: "grocery", cost: 10, currency: "EUR" }),
        row({ source: "out", cost: 100000, currency: "IDR" }),
        row({ source: "out", cost: 5, currency: "GBP" }),
      ],
      { EUR: 1.08, IDR: 0.000061 },
      "USD",
    );
    expect(s.grocery).toBe(10.8);
    expect(s.out).toBe(6.1);
    expect(s.total).toBe(16.9);
    expect(s.missingRates).toEqual(["GBP"]);
  });

  it("week of Nov 8 sample: Subway only", () => {
    const s = weekSpend(
      [
        row({ source: "out", cost: 4.45 }),
        row({ source: "out", cost: 0 }),
        row({ source: "home", cost: 1.23 }),
      ],
      {},
      "USD",
    );
    expect(s.total).toBe(4.45);
  });
});

describe("weekWeightAvg", () => {
  it("averages weight rows only", () => {
    expect(
      weekWeightAvg([
        row({ meal: "weight", qty: 75.3 }),
        row({ meal: "weight", qty: 74.8 }),
        row({ qty: 300 }),
      ]),
    ).toEqual({ avg: 75.1, count: 2 });
    expect(weekWeightAvg([row({ qty: 300 })])).toEqual({ avg: null, count: 0 });
  });
});

describe("toBase", () => {
  it("handles base, missing currency and unknown rate", () => {
    expect(toBase(5, "USD", "USD", {})).toBe(5);
    expect(toBase(5, null, "USD", {})).toBe(5);
    expect(toBase(5, "EUR", "USD", {})).toBeNull();
    expect(toBase(null, "USD", "USD", {})).toBeNull();
  });
});

describe("pantry", () => {
  const rates = { EUR: 1.1 };
  it("stock left = start + bought - used to date, in the base currency", () => {
    const p = pantry(
      [
        { kind: "bought", scope: "week", currency: "USD", total: 50, unknown: 0 },
        { kind: "used", scope: "week", currency: "USD", total: 12.5, unknown: 0 },
        { kind: "used", scope: "week", currency: null, total: null, unknown: 3 },
        { kind: "bought", scope: "to_date", currency: "USD", total: 70.5, unknown: 0 },
        { kind: "bought", scope: "to_date", currency: "EUR", total: 10, unknown: 0 },
        { kind: "used", scope: "to_date", currency: "USD", total: 71.61, unknown: 0 },
      ],
      rates,
      "USD",
      20,
    );
    expect(p).toEqual({ weekBought: 50, weekUsed: 12.5, left: 29.89, usedUnknown: 3, missingRates: [] });
  });
  it("no start counts as 0 and missing rates are reported, not guessed", () => {
    const p = pantry([{ kind: "bought", scope: "to_date", currency: "GBP", total: 9, unknown: 0 }], rates, "USD", null);
    expect(p.left).toBe(0);
    expect(p.missingRates).toEqual(["GBP"]);
  });
});
