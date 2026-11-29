// Home screen numbers worked out from the day's data (pure, tested).
import type { Entry } from "./entries";

export const MAIN_MEALS = ["breakfast", "lunch", "dinner"] as const;
export type MainMeal = (typeof MAIN_MEALS)[number];

/** The next main meal not logged yet today, judged by the local hour (breakfast before 11, lunch before 16). */
export function nextMeal(entries: Pick<Entry, "meal">[], hour: number): MainMeal | null {
  const logged = new Set(entries.map((e) => e.meal));
  const start = hour < 11 ? 0 : hour < 16 ? 1 : 2;
  for (const m of MAIN_MEALS.slice(start)) if (!logged.has(m)) return m;
  return null;
}

/** 0..1 share of a target, or 0 when either side is unknown. */
export function share(value: number | null | undefined, target: number | null | undefined): number {
  if (value == null || !target || target <= 0) return 0;
  return Math.max(0, Math.min(1, value / target));
}

/** Local hour (0-23) in a time zone. */
export function hourIn(timeZone: string, now: Date = new Date()): number {
  const h = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(now);
  return Number(h) % 24;
}
