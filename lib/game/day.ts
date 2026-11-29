// What a day looks like for the game, from data the app already has (pure).
import { kcalRange } from "./levels";
import type { DayResult } from "./streaks";

export type DayFacts = {
  date: string;
  kcal: number | null;
  protein: number | null;
  fiber: number | null;
  meals: string[]; // meals with rows (breakfast, lunch, dinner, snack)
  weighed: boolean;
  planned: string; // session type from the schedule, or "rest"
  workouts: Array<{ status: string; session_type: string }>;
};
export type Targets = { kcal: number | null; protein_g: number | null; fiber_g: number | null };

export const MAIN = ["breakfast", "lunch", "dinner"] as const;

export const allMeals = (f: DayFacts) => MAIN.every((m) => f.meals.includes(m));
export const proteinHit = (f: DayFacts, t: Targets) => t.protein_g != null && f.protein != null && f.protein >= t.protein_g;
export const fiberHit = (f: DayFacts, t: Targets) => t.fiber_g != null && f.fiber != null && f.fiber >= t.fiber_g;
export const trained = (f: DayFacts) => f.workouts.some((w) => w.status === "done");

export function kcalState(f: DayFacts, t: Targets): "none" | "floor" | "under" | "in" | "over" {
  if (t.kcal == null || f.kcal == null) return "none";
  const r = kcalRange(t.kcal);
  if (f.kcal < r.floor) return "floor";
  if (f.kcal < r.low) return "under";
  if (f.kcal > r.high) return "over";
  return "in";
}

export function streakResults(f: DayFacts, t: Targets): Record<"log" | "protein" | "training", DayResult> {
  const training: DayResult = trained(f)
    ? "hit"
    : f.planned === "rest" || f.workouts.some((w) => w.status === "moved")
      ? "skip"
      : "miss";
  return {
    log: allMeals(f) ? "hit" : "miss",
    protein: t.protein_g == null ? "skip" : proteinHit(f, t) ? "hit" : "miss",
    training,
  };
}

/** One plain line for the Day report (docs/10). */
export function reportLine(f: DayFacts, t: Targets): string {
  if (!f.meals.length) return "Nothing logged that day.";
  const k = kcalState(f, t);
  if (k === "floor" && t.kcal) return `Under the calorie floor (${kcalRange(t.kcal).floor.toLocaleString("en-US")} kcal), so no calorie XP; eat a bit more tomorrow.`;
  if (t.protein_g != null && f.protein != null && f.protein < t.protein_g) {
    const short = Math.round(t.protein_g - f.protein);
    return `Protein short by ${short} g; add whey or Greek yogurt tomorrow.`;
  }
  if (k === "over" && t.kcal) return `Over the calorie range by ${Math.round((f.kcal ?? 0) - kcalRange(t.kcal).high)} kcal.`;
  if (!allMeals(f)) return "Not every meal was logged; log all three to keep the streak.";
  return "Protein and calories on target.";
}
