// XP table (docs/10). Defaults; each person can override values in Settings → Game (game_config.xp_table).
export type XpRule = { xp: number; cap: number | null; coins?: number; label: string };

export const DEFAULT_XP = {
  meal: { xp: 10, cap: 50, label: "Log a meal" },
  day_closed: { xp: 30, cap: 30, label: "All meals of the day logged" },
  protein: { xp: 40, cap: 40, label: "Protein target hit" },
  kcal_range: { xp: 40, cap: 40, label: "Kcal in range" },
  fiber: { xp: 15, cap: 15, label: "Fiber target hit" },
  weigh_in: { xp: 15, cap: 15, label: "Weigh-in" },
  workout: { xp: 80, cap: 80, label: "Planned workout logged" },
  pr: { xp: 50, cap: 150, label: "New PR on a lift" },
  progression: { xp: 20, cap: 100, label: "Progression earned" },
  steps: { xp: 15, cap: 25, label: "Steps ≥ 6k (25 at 8k)" },
  cook: { xp: 40, cap: 80, label: "Cook a recipe" },
  ate_it: { xp: 10, cap: 40, label: "Ate it on a planned meal" },
  recipe_saved: { xp: 15, cap: 45, label: "Save a new recipe" },
  receipt: { xp: 15, cap: 15, label: "Grocery receipt logged" },
  week_locked: { xp: 60, cap: null, label: "Week planned and locked" },
  chest: { xp: 50, cap: null, coins: 10, label: "All 3 daily quests (chest)" },
} satisfies Record<string, XpRule>;

export type XpKind = keyof typeof DEFAULT_XP;
export type XpTable = Record<XpKind, XpRule>;

/** Defaults with the person's overrides (only xp values are editable; caps scale with them). */
export function xpTable(overrides: Partial<Record<string, number>> | null | undefined): XpTable {
  const out = {} as XpTable;
  for (const [k, rule] of Object.entries(DEFAULT_XP) as Array<[XpKind, XpRule]>) {
    const o = overrides?.[k];
    if (typeof o === "number" && Number.isFinite(o) && o >= 0 && o <= 1000 && o !== rule.xp) {
      const factor = rule.xp ? o / rule.xp : 1;
      out[k] = { ...rule, xp: Math.round(o), cap: rule.cap == null ? null : Math.round(rule.cap * factor) };
    } else out[k] = { ...rule };
  }
  return out;
}

/** XP still allowed today for a kind with a daily cap. */
export function capped(want: number, alreadyToday: number, cap: number | null): number {
  if (cap == null) return Math.max(0, want);
  return Math.max(0, Math.min(want, cap - alreadyToday));
}
