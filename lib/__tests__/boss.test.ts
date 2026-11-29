import { describe, expect, it } from "vitest";
import { bossDamage, bossName, bossReward, damagePct, hits } from "../game/boss";

describe("weekly boss", () => {
  const teo = { sessionsPlanned: 5, sessionsDone: 4, proteinDays: 5, kcalDays: 4, weighIns: 1, fullLogDays: 6 };
  const her = { sessionsPlanned: 3, sessionsDone: 2, proteinDays: 3, kcalDays: 5, weighIns: 0, fullLogDays: 4 };

  it("drains by both people's counts; over budget gives no budget damage", () => {
    const d = bossDamage([teo, her], 112, 100);
    expect(d).toEqual({ training: 0.75, protein: 0.8, kcal: 0.9, budget: 0, data: 11 / 14 });
    expect(damagePct(d)).toBe(65);
    expect(bossReward(65)).toEqual({ result: "lose", xp: 98, coins: 0 });
  });
  it("wins at 80% with the budget kept", () => {
    const d = bossDamage([teo, her], 88, 100);
    expect(d.budget).toBe(1);
    expect(damagePct(d)).toBe(85);
    expect(bossReward(85)).toEqual({ result: "win", xp: 200, coins: 40 });
  });
  it("names rotate by week and hits count per person", () => {
    expect(bossName("2026-11-29")).not.toBe(bossName("2026-12-06"));
    expect(bossName("2026-11-29")).toBe(bossName("2026-11-29"));
    expect(hits(teo)).toBe(20);
  });
});

import { habitDone, isDue } from "../game/habits";

describe("habits", () => {
  it("knows when a habit is due", () => {
    expect(isDue({ active: true, schedule: { type: "daily" } }, "2026-11-30", 0)).toBe(true);
    expect(isDue({ active: true, schedule: { type: "days", days: ["mon", "wed"] } }, "2026-11-30", 0)).toBe(true); // Monday
    expect(isDue({ active: true, schedule: { type: "days", days: ["mon", "wed"] } }, "2026-12-01", 0)).toBe(false);
    expect(isDue({ active: true, schedule: { type: "weekly", times: 3 } }, "2026-12-01", 3)).toBe(false);
    expect(isDue({ active: false, schedule: { type: "daily" } }, "2026-12-01", 0)).toBe(false);
  });
  it("checks numbers against the target", () => {
    expect(habitDone({ check_type: "number", target_number: 20 }, 15, true)).toBe(false);
    expect(habitDone({ check_type: "number", target_number: 20 }, 25, true)).toBe(true);
    expect(habitDone({ check_type: "tap", target_number: null }, null, true)).toBe(true);
  });
});
