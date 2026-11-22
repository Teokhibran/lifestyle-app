// Day and week totals. Unknown values (null) are never counted as 0:
// a total is null when no row has the value, and `missing` counts rows without it.

import { FOOD_MEALS, NUTRIENT_KEYS, type EntryFields, type NutrientKey } from "./entries";

export type Rates = Record<string, number>;

type MoneyRow = Pick<EntryFields, "cost" | "currency">;

/** Converts a cost to the base currency. rates[X] = value of 1 X in base. null when no rate. */
export function toBase(
  cost: number | null,
  currency: string | null,
  base: string,
  rates: Rates,
): number | null {
  if (cost == null) return null;
  if (!currency || currency.toUpperCase() === base.toUpperCase()) return cost;
  const rate = rates[currency.toUpperCase()] ?? rates[currency];
  return typeof rate === "number" && Number.isFinite(rate) ? cost * rate : null;
}

const round = (n: number, dp = 2) => Math.round(n * 10 ** dp) / 10 ** dp;

export function isFoodRow(e: Pick<EntryFields, "meal">): boolean {
  return (FOOD_MEALS as readonly string[]).includes(e.meal);
}

export type DayTotals = Record<NutrientKey, number | null> & {
  cost: number | null;
  rows: number;
  /** rows where the value is unknown, per key */
  missing: Partial<Record<NutrientKey | "cost", number>>;
};

/** Sums of nutrients and cost (in base currency) for food rows. Grocery and weight rows are ignored. */
export function dayTotals(
  entries: Array<Pick<EntryFields, "meal" | NutrientKey | "cost" | "currency">>,
  opts: { base?: string; rates?: Rates } = {},
): DayTotals {
  const base = opts.base ?? "USD";
  const rates = opts.rates ?? {};
  const food = entries.filter(isFoodRow);
  const out = { rows: food.length, missing: {} } as DayTotals;

  for (const key of [...NUTRIENT_KEYS, "cost"] as const) {
    let sum: number | null = null;
    let missing = 0;
    for (const e of food) {
      const v = key === "cost" ? toBase(e.cost, e.currency, base, rates) : e[key];
      if (v == null) missing++;
      else sum = (sum ?? 0) + v;
    }
    out[key] = sum == null ? null : round(sum, key === "cost" ? 2 : 1);
    if (missing) out.missing[key] = missing;
  }
  return out;
}

export type WeekSpend = {
  total: number;
  grocery: number;
  out: number;
  /** currencies with no rate; those rows are left out of the total */
  missingRates: string[];
};

/**
 * Food spend: grocery rows + food bought out (source = out), converted to the base currency.
 * Rows from home (cost = share of groceries already counted) are not added.
 */
export function weekSpend(
  entries: Array<Pick<EntryFields, "meal" | "source"> & MoneyRow>,
  rates: Rates,
  base: string,
): WeekSpend {
  let grocery = 0;
  let out = 0;
  const missing = new Set<string>();
  for (const e of entries) {
    const isGrocery = e.meal === "grocery";
    const isOut = !isGrocery && e.source === "out" && isFoodRow(e);
    if (!isGrocery && !isOut) continue;
    if (e.cost == null) continue;
    const v = toBase(e.cost, e.currency, base, rates);
    if (v == null) {
      missing.add((e.currency ?? "").toUpperCase());
      continue;
    }
    if (isGrocery) grocery += v;
    else out += v;
  }
  return {
    total: round(grocery + out),
    grocery: round(grocery),
    out: round(out),
    missingRates: [...missing],
  };
}

/** Average of weight rows (kg), or null when there are none. */
export function weekWeightAvg(
  entries: Array<Pick<EntryFields, "meal" | "qty">>,
): { avg: number | null; count: number } {
  const w = entries.filter((e) => e.meal === "weight" && e.qty != null).map((e) => e.qty as number);
  if (!w.length) return { avg: null, count: 0 };
  return { avg: round(w.reduce((a, b) => a + b, 0) / w.length, 1), count: w.length };
}

export type PantryRow = {
  kind: "bought" | "used";
  scope: "week" | "to_date";
  currency: string | null;
  total: number | null;
  unknown: number;
};

export type Pantry = {
  /** groceries bought this week (household) */
  weekBought: number;
  /** home food eaten this week (every member's portion cost) */
  weekUsed: number;
  /** value of food at home at the end of the day: start + bought - used, to date */
  left: number;
  /** home food rows with no cost, left out of "used" */
  usedUnknown: number;
  missingRates: string[];
};

/** Food stock at home, from household_pantry() totals, in the base currency. */
export function pantry(rows: PantryRow[], rates: Rates, base: string, start: number | null): Pantry {
  const sum = { week: { bought: 0, used: 0 }, to_date: { bought: 0, used: 0 } };
  const missing = new Set<string>();
  let usedUnknown = 0;
  for (const r of rows) {
    if (r.kind === "used" && r.scope === "week") usedUnknown += Number(r.unknown) || 0;
    if (r.total == null) continue;
    const v = toBase(Number(r.total), r.currency, base, rates);
    if (v == null) {
      missing.add((r.currency ?? "").toUpperCase());
      continue;
    }
    sum[r.scope][r.kind] += v;
  }
  return {
    weekBought: round(sum.week.bought),
    weekUsed: round(sum.week.used),
    left: round((start ?? 0) + sum.to_date.bought - sum.to_date.used),
    usedUnknown,
    missingRates: [...missing],
  };
}
