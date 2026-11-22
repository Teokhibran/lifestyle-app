// Numbers for the Saturday wrap, computed in code (docs/04: the model gets them, it doesn't add them up).
import type { Entry, NutrientKey } from "./entries";
import { isFoodRow } from "./totals";

/** Typical adult daily needs, used only to rank which vitamins and minerals ran lowest. */
export const TYPICAL_NEEDS: Partial<Record<NutrientKey, { amount: number; label: string; unit: string }>> = {
  potassium_mg: { amount: 3400, label: "potassium", unit: "mg" },
  calcium_mg: { amount: 1000, label: "calcium", unit: "mg" },
  iron_mg: { amount: 8, label: "iron", unit: "mg" },
  magnesium_mg: { amount: 420, label: "magnesium", unit: "mg" },
  zinc_mg: { amount: 11, label: "zinc", unit: "mg" },
  vit_a_mcg: { amount: 900, label: "vitamin A", unit: "mcg" },
  vit_c_mg: { amount: 90, label: "vitamin C", unit: "mg" },
  vit_d_mcg: { amount: 15, label: "vitamin D", unit: "mcg" },
  b12_mcg: { amount: 2.4, label: "B12", unit: "mcg" },
  folate_mcg: { amount: 400, label: "folate", unit: "mcg" },
};

export type LowNutrient = { key: string; label: string; avg: number; need: number; unit: string; pct: number };

export type WrapStats = {
  days_logged: number;
  avg_kcal: number | null;
  avg_protein: number | null;
  avg_fiber: number | null;
  target_kcal: number | null;
  target_protein: number | null;
  spend: number;
  budget: number | null;
  avg_weight_kg: number | null;
  prev_avg_weight_kg: number | null;
  weigh_ins: number;
  sessions_done: number;
  sessions_planned: number;
  low_nutrients: LowNutrient[];
};

const r = (n: number, dp = 0) => Math.round(n * 10 ** dp) / 10 ** dp;
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/** Per-day sums of one nutrient over days that have at least one known value. */
function dailyAverage(rows: Array<Pick<Entry, "date">> & Array<Record<string, unknown>>, key: string): { avg: number | null; days: number } {
  const byDay = new Map<string, number>();
  for (const e of rows) {
    const v = e[key];
    if (v == null) continue;
    byDay.set(e.date as string, (byDay.get(e.date as string) ?? 0) + Number(v));
  }
  return { avg: avg([...byDay.values()]), days: byDay.size };
}

export function wrapStats(input: {
  entries: Entry[]; // own rows for the week (any meal)
  prevWeights: number[]; // kg, previous week
  spend: number;
  budget: number | null;
  targets: { kcal: number | null; protein_g: number | null };
  sessionsDone: number;
  sessionsPlanned: number;
}): WrapStats {
  const food = input.entries.filter(isFoodRow) as unknown as Array<Entry & Record<string, unknown>>;
  const days = new Set(food.map((e) => e.date)).size;
  const kcal = dailyAverage(food, "kcal");
  const protein = dailyAverage(food, "protein_g");
  const fiber = dailyAverage(food, "fiber_g");
  const weights = input.entries.filter((e) => e.meal === "weight" && e.qty != null).map((e) => Number(e.qty));

  const lows: LowNutrient[] = [];
  for (const [key, need] of Object.entries(TYPICAL_NEEDS)) {
    if (!need) continue;
    const a = dailyAverage(food, key);
    // Only rank nutrients known on at least half the logged days; a blank column isn't a deficiency.
    if (a.avg == null || a.days < Math.max(1, Math.ceil(days / 2))) continue;
    lows.push({ key, label: need.label, avg: r(a.avg, 1), need: need.amount, unit: need.unit, pct: r((a.avg / need.amount) * 100) });
  }
  lows.sort((a, b) => a.pct - b.pct);

  const w = avg(weights);
  const pw = avg(input.prevWeights);
  return {
    days_logged: days,
    avg_kcal: kcal.avg == null ? null : r(kcal.avg),
    avg_protein: protein.avg == null ? null : r(protein.avg),
    avg_fiber: fiber.avg == null ? null : r(fiber.avg),
    target_kcal: input.targets.kcal,
    target_protein: input.targets.protein_g,
    spend: r(input.spend, 2),
    budget: input.budget,
    avg_weight_kg: w == null ? null : r(w, 1),
    prev_avg_weight_kg: pw == null ? null : r(pw, 1),
    weigh_ins: weights.length,
    sessions_done: input.sessionsDone,
    sessions_planned: input.sessionsPlanned,
    low_nutrients: lows.slice(0, 3),
  };
}

/** Sum of estimated prices; null when no item has a price. */
export function groceryTotal(items: Array<{ est_price?: number | null }>): number | null {
  const known = items.map((i) => i.est_price).filter((p): p is number => typeof p === "number" && Number.isFinite(p));
  return known.length ? r(known.reduce((a, b) => a + b, 0), 2) : null;
}
