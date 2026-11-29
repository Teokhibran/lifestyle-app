// Streak rules (docs/10): rest days never break a streak; a miss uses a shield if there is one.
export type DayResult = "hit" | "miss" | "skip";
export type Streak = { current: number; best: number; shields: number; last_date: string | null };

export const MILESTONES = [7, 14, 30, 60, 100];

export function nextStreak(prev: Streak, result: DayResult, date: string): Streak & { milestone: number | null; usedShield: boolean } {
  if (result === "skip") return { ...prev, last_date: date, milestone: null, usedShield: false };
  if (result === "hit") {
    const current = prev.current + 1;
    return { current, best: Math.max(prev.best, current), shields: prev.shields, last_date: date, milestone: MILESTONES.includes(current) ? current : null, usedShield: false };
  }
  if (prev.shields > 0) return { ...prev, shields: prev.shields - 1, last_date: date, milestone: null, usedShield: true };
  return { ...prev, current: 0, last_date: date, milestone: null, usedShield: false };
}

/** Current streak from a run of past results, newest last (used once to start from existing rows). */
export function streakFromHistory(results: DayResult[]): { current: number; best: number } {
  let current = 0;
  let best = 0;
  for (const r of results) {
    if (r === "skip") continue;
    current = r === "hit" ? current + 1 : 0;
    best = Math.max(best, current);
  }
  return { current, best };
}

/** A full week of logging earns one shield per streak (max 1 held). */
export function addWeeklyShield(s: Streak, fullWeek: boolean): Streak {
  return fullWeek ? { ...s, shields: Math.min(1, s.shields + 1) } : s;
}
