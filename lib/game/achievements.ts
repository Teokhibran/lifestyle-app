// Achievement rules (docs/10). Counts come from the server; this decides what is unlocked (pure).
export type AchievementRule = { type: string; n?: number; kind?: string; match?: string; lb?: number; kg?: number };
export type Counts = {
  meals: number;
  bestStreak: Record<string, number>;
  proteinDays: number;
  prs: number;
  maxLiftLb: Record<string, number>; // "bench" → heaviest top set in lb
  unassistedPullup: boolean;
  weightDropKg: number | null; // start weekly average minus latest weekly average
  lastWeekDropKg: number | null; // latest week vs the week before
  maxLossKgWeek: number;
  atGoal: boolean;
  recipesSaved: number;
  videoRecipe: boolean;
  cooked: number;
  budgetWeeks: number;
  bosses: number;
  legWeeks: number;
  cities: number;
};

export function isUnlocked(rule: AchievementRule, c: Counts): boolean {
  const n = rule.n ?? 1;
  switch (rule.type) {
    case "meals":
      return c.meals >= n;
    case "streak":
      return (c.bestStreak[rule.kind ?? "log"] ?? 0) >= n;
    case "protein_days":
      return c.proteinDays >= n;
    case "prs":
      return c.prs >= n;
    case "lift":
      return (c.maxLiftLb[rule.match ?? ""] ?? 0) >= (rule.lb ?? Infinity);
    case "pullup":
      return c.unassistedPullup;
    case "weight_drop":
      // No reward for losing faster than the person's safe rate (docs/10).
      return c.weightDropKg != null && c.weightDropKg >= (rule.kg ?? Infinity) && (c.lastWeekDropKg ?? 0) <= c.maxLossKgWeek;
    case "goal_weight":
      return c.atGoal && (c.lastWeekDropKg ?? 0) <= c.maxLossKgWeek;
    case "recipes_saved":
      return c.recipesSaved >= n;
    case "video_recipe":
      return c.videoRecipe;
    case "cooked":
      return c.cooked >= n;
    case "budget_weeks":
      return c.budgetWeeks >= n;
    case "bosses":
      return c.bosses >= n;
    case "leg_weeks":
      return c.legWeeks >= n;
    case "cities":
      return c.cities >= n;
    default:
      return false;
  }
}
