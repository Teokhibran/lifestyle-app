// Custom habits (docs/10): schedule daily / days of the week / x per week. Pure.
import { weekdayKey } from "@/lib/dates";

export type HabitSchedule = { type: "daily" } | { type: "days"; days: string[] } | { type: "weekly"; times: number };
export type Habit = { id: string; name: string; xp: number; schedule: HabitSchedule; check_type: "tap" | "number"; target_number: number | null; active: boolean };

/** Is it due on this date? x-per-week habits are due until done that many times this week. */
export function isDue(h: Pick<Habit, "schedule" | "active">, date: string, doneThisWeekBefore: number): boolean {
  if (!h.active) return false;
  const s = h.schedule ?? { type: "daily" };
  if (s.type === "days") return (s.days ?? []).includes(weekdayKey(date));
  if (s.type === "weekly") return doneThisWeekBefore < Math.max(1, s.times ?? 1);
  return true;
}

export function habitDone(h: Pick<Habit, "check_type" | "target_number">, value: number | null | undefined, logged: boolean): boolean {
  if (!logged) return false;
  if (h.check_type === "number" && h.target_number != null) return (value ?? 0) >= h.target_number;
  return true;
}
