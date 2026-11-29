// Stats 0-100 from the last 28 days (docs/10), recalculated at the nightly close (pure).
export type Stats = { str: number; end: number; nut: number; dis: number; chef: number; gold: number };
export type StatInput = {
  days: Array<{ logged: boolean; inRange: boolean; proteinHit: boolean; allMeals: boolean }>; // the 28 days
  weighInWeeks: number; // of the last 4 weeks
  liftGains: number[]; // per lift: latest top weight / first top weight - 1
  cardioSessions: number;
  avgSteps: number | null;
  homeRows: number;
  foodRows: number;
  recipesCooked: number;
  budgetWeeksUnder: number; // of the last 4 household weeks
};

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export function computeStats(i: StatInput): Stats {
  const logged = i.days.filter((d) => d.logged);
  const pct = (n: number, d: number) => (d ? (n / d) * 100 : 0);
  const nut = logged.length ? (pct(logged.filter((d) => d.inRange).length, logged.length) + pct(logged.filter((d) => d.proteinHit).length, logged.length)) / 2 : 0;
  const dis = pct(i.days.filter((d) => d.allMeals).length, i.days.length || 28) * 0.8 + pct(i.weighInWeeks, 4) * 0.2;
  const avgGain = i.liftGains.length ? i.liftGains.reduce((a, b) => a + b, 0) / i.liftGains.length : null;
  const str = avgGain == null ? 0 : 30 + 400 * avgGain;
  const end = i.avgSteps != null ? pct(i.avgSteps, 6000) : pct(i.cardioSessions, 8);
  const chef = pct(i.homeRows, i.foodRows || 1) * 0.8 + Math.min(20, i.recipesCooked * 2);
  const gold = pct(i.budgetWeeksUnder, 4);
  return { str: clamp(str), end: clamp(end), nut: clamp(nut), dis: clamp(dis), chef: clamp(chef), gold: clamp(gold) };
}

export const STAT_HELP: Record<keyof Stats, string> = {
  str: "Best sets on your main lifts compared with your first logged ones; PRs push it up.",
  end: "Average steps vs 6k when logged; otherwise cardio sessions (8 in 4 weeks = 100).",
  nut: "Share of logged days in your kcal range and at your protein target.",
  dis: "Days with every meal logged, plus weekly weigh-ins.",
  chef: "Share of food cooked at home, plus recipes cooked.",
  gold: "Household weeks under the food budget (last 4). Same for both of you.",
};
