// Level curve and kcal range from docs/10. Pure; Phase 8 builds awards on top.

/** Cumulative XP needed to reach level n: round(250 * n^1.5); level 1 starts at 0. */
export function xpToReach(level: number): number {
  return level <= 1 ? 0 : Math.round(250 * Math.pow(level, 1.5));
}

/** Level, XP into it and XP span of it, from total XP. */
export function levelFromXp(total: number): { level: number; into: number; span: number } {
  let level = 1;
  while (xpToReach(level + 1) <= total) level++;
  const base = xpToReach(level);
  return { level, into: total - base, span: xpToReach(level + 1) - base };
}

const TITLES = ["Rookie", "Apprentice", "Regular", "Athlete", "Veteran", "Elite", "Legend"];
/** A new title every 5 levels. */
export function titleFor(level: number): string {
  return TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 5))];
}

/** The calorie range that earns XP: target - 150 to target + 100, and the floor max(1200, target - 400). */
export function kcalRange(target: number): { low: number; high: number; floor: number } {
  return { low: target - 150, high: target + 100, floor: Math.max(1200, target - 400) };
}

/** Avatar gear unlocked by level (docs/10): headband, belt, gloves, cape. */
export const GEAR: Array<{ key: string; label: string; level: number }> = [
  { key: "headband", label: "Headband", level: 1 },
  { key: "belt", label: "Belt", level: 5 },
  { key: "gloves", label: "Gloves", level: 10 },
  { key: "cape", label: "Cape", level: 15 },
];
export const gearFor = (level: number) => GEAR.filter((g) => level >= g.level).map((g) => g.key);
