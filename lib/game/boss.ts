// Weekly household boss (docs/10). Five attacks, 20% of HP each, filled by both people. Pure.
export type MemberWeek = { sessionsPlanned: number; sessionsDone: number; proteinDays: number; kcalDays: number; weighIns: number; fullLogDays: number };
export type Attack = "training" | "protein" | "kcal" | "budget" | "data";
export type BossDamage = Record<Attack, number>; // 0..1 each

export const BOSS_NAMES = ["The Pastry Golem", "Budget Hydra", "Sofa Lich", "Sugar Wraith", "Snooze Troll", "Takeout Dragon", "Couch Kraken", "Midnight Muncher"];
export const LOOT = ["crown", "medal", "sunglasses", "star badge"];

/** Same name for both people all week; rotates weekly. */
export function bossName(weekStart: string): string {
  const n = Math.floor(new Date(`${weekStart}T12:00:00Z`).getTime() / (7 * 864e5));
  return BOSS_NAMES[((n % BOSS_NAMES.length) + BOSS_NAMES.length) % BOSS_NAMES.length];
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function bossDamage(members: MemberWeek[], spend: number, budget: number | null): BossDamage {
  const m = Math.max(1, members.length);
  const sum = (k: keyof MemberWeek) => members.reduce((a, x) => a + Math.max(0, x[k]), 0);
  const planned = sum("sessionsPlanned");
  return {
    training: planned ? clamp(sum("sessionsDone") / planned) : 1,
    protein: clamp(sum("proteinDays") / (5 * m)),
    kcal: clamp(sum("kcalDays") / (5 * m)),
    // Under budget = full damage; over = none (docs/10).
    budget: budget == null || budget <= 0 ? 0 : spend <= budget ? 1 : 0,
    // 1 weigh-in + 6 full-log days each.
    data: clamp(members.reduce((a, x) => a + Math.min(1, x.weighIns) + Math.min(6, x.fullLogDays), 0) / (7 * m)),
  };
}

/** Percent of HP taken (0-100). */
export const damagePct = (d: BossDamage) => Math.round(((d.training + d.protein + d.kcal + d.budget + d.data) / 5) * 100);

/** Win at 80% or more: +200 XP and +40 coins each and one item; a loss still pays damage% × 150 XP. */
export function bossReward(pct: number): { result: "win" | "lose"; xp: number; coins: number } {
  return pct >= 80 ? { result: "win", xp: 200, coins: 40 } : { result: "lose", xp: Math.round((pct / 100) * 150), coins: 0 };
}

/** A person's hit count for the partner chip (sessions + protein days + kcal days + weigh-ins + full-log days). */
export const hits = (w: MemberWeek) => w.sessionsDone + w.proteinDays + w.kcalDays + Math.min(1, w.weighIns) + w.fullLogDays;
