import { describe, expect, it } from "vitest";
import { isUnlocked, type Counts } from "../game/achievements";
import { kcalState, reportLine, streakResults, type DayFacts } from "../game/day";
import { pickQuests, questProgress } from "../game/quests";
import { computeStats } from "../game/stats";
import { addWeeklyShield, nextStreak, streakFromHistory } from "../game/streaks";
import { capped, DEFAULT_XP, xpTable } from "../game/xp";

const T = { kcal: 1900, protein_g: 140, fiber_g: 30 };
const day = (o: Partial<DayFacts> = {}): DayFacts => ({
  date: "2026-11-30",
  kcal: 1850,
  protein: 145,
  fiber: 20,
  meals: ["breakfast", "lunch", "dinner"],
  weighed: false,
  planned: "push",
  workouts: [],
  ...o,
});

describe("XP caps and table", () => {
  it("caps a kind per day", () => {
    expect(capped(10, 40, 50)).toBe(10);
    expect(capped(10, 45, 50)).toBe(5);
    expect(capped(10, 50, 50)).toBe(0);
    expect(capped(60, 0, null)).toBe(60);
  });
  it("applies overrides and scales caps", () => {
    const t = xpTable({ meal: 20 });
    expect(t.meal).toMatchObject({ xp: 20, cap: 100 });
    expect(t.protein.xp).toBe(DEFAULT_XP.protein.xp);
    expect(xpTable({ meal: -5 }).meal.xp).toBe(10);
  });
});

describe("calorie floor per person", () => {
  it("is max(1200, target - 400)", () => {
    expect(kcalState(day({ kcal: 1450 }), T)).toBe("floor"); // Teo: floor 1500
    expect(kcalState(day({ kcal: 1550 }), T)).toBe("under");
    expect(kcalState(day({ kcal: 1800 }), T)).toBe("in");
    expect(kcalState(day({ kcal: 2050 }), T)).toBe("over");
    expect(kcalState(day({ kcal: 1150 }), { ...T, kcal: 1500 })).toBe("floor"); // floor 1200
    expect(kcalState(day({ kcal: 1250 }), { ...T, kcal: 1500 })).toBe("under");
  });
  it("says so in the day report", () => {
    expect(reportLine(day({ kcal: 1300 }), T)).toMatch(/calorie floor \(1,500 kcal\)/);
    expect(reportLine(day({ protein: 122 }), T)).toBe("Protein short by 18 g; add whey or Greek yogurt tomorrow.");
  });
});

describe("streaks", () => {
  it("rest days never break the training streak", () => {
    const r = streakResults(day({ planned: "rest" }), T);
    expect(r.training).toBe("skip");
    const s = nextStreak({ current: 3, best: 3, shields: 0, last_date: null }, r.training, "2026-11-29");
    expect(s.current).toBe(3);
  });
  it("a missed training day breaks it unless a shield is held", () => {
    const miss = streakResults(day({ planned: "push" }), T).training;
    expect(miss).toBe("miss");
    expect(nextStreak({ current: 3, best: 5, shields: 0, last_date: null }, miss, "d").current).toBe(0);
    const sh = nextStreak({ current: 3, best: 5, shields: 1, last_date: null }, miss, "d");
    expect(sh).toMatchObject({ current: 3, shields: 0, usedShield: true });
  });
  it("counts hits, milestones and history", () => {
    const s = nextStreak({ current: 6, best: 6, shields: 0, last_date: null }, "hit", "d");
    expect(s).toMatchObject({ current: 7, best: 7, milestone: 7 });
    expect(streakFromHistory(["hit", "miss", "hit", "skip", "hit"])).toEqual({ current: 2, best: 2 });
    expect(addWeeklyShield({ current: 1, best: 1, shields: 1, last_date: null }, true).shields).toBe(1);
    expect(addWeeklyShield({ current: 1, best: 1, shields: 0, last_date: null }, true).shields).toBe(1);
  });
  it("a moved session doesn't count against it", () => {
    expect(streakResults(day({ workouts: [{ status: "moved", session_type: "push" }] }), T).training).toBe("skip");
    expect(streakResults(day({ workouts: [{ status: "done", session_type: "push" }] }), T).training).toBe("hit");
  });
});

describe("quests", () => {
  const xp = xpTable(null);
  it("picks session first on training days, then the lagging food quest", () => {
    const q = pickQuests({ facts: { planned: "push" }, targets: T, weighDay: false, weekProteinDays: 1, weekKcalDays: 3, xp });
    expect(q.map((x) => x.key)).toEqual(["session", "protein", "kcal"]);
    const r = pickQuests({ facts: { planned: "rest" }, targets: T, weighDay: true, weekProteinDays: 4, weekKcalDays: 1, xp });
    expect(r.map((x) => x.key)).toEqual(["weigh_in", "kcal", "protein"]);
    const s = pickQuests({ facts: { planned: "rest" }, targets: T, weighDay: false, weekProteinDays: 0, weekKcalDays: 0, xp });
    expect(s.map((x) => x.key)).toEqual(["protein", "kcal", "meals"]);
  });
  it("measures progress", () => {
    expect(questProgress("protein", day({ protein: 70 }), T)).toBe(0.5);
    expect(questProgress("kcal", day({ kcal: 1800 }), T)).toBe(1);
    expect(questProgress("kcal", day({ kcal: 2200 }), T)).toBe(0);
    expect(questProgress("meals", day({ meals: ["breakfast"] }), T)).toBeCloseTo(1 / 3);
    expect(questProgress("session", day({ workouts: [{ status: "done", session_type: "push" }] }), T)).toBe(1);
  });
});

describe("stats", () => {
  it("stays within 0-100", () => {
    const s = computeStats({
      days: Array.from({ length: 28 }, (_, i) => ({ logged: true, inRange: i % 2 === 0, proteinHit: true, allMeals: true })),
      weighInWeeks: 4,
      liftGains: [0.1, 0.05],
      cardioSessions: 0,
      avgSteps: null,
      homeRows: 30,
      foodRows: 40,
      recipesCooked: 0,
      budgetWeeksUnder: 2,
    });
    expect(s).toEqual({ str: 60, end: 0, nut: 75, dis: 100, chef: 60, gold: 50 });
  });
});

describe("achievements", () => {
  const base: Counts = {
    meals: 0, bestStreak: {}, proteinDays: 0, prs: 0, maxLiftLb: {}, unassistedPullup: false, weightDropKg: null,
    lastWeekDropKg: null, maxLossKgWeek: 0.7, atGoal: false, recipesSaved: 0, videoRecipe: false, cooked: 0, budgetWeeks: 0,
    bosses: 0, legWeeks: 0, cities: 0,
  };
  it("unlocks on counts", () => {
    expect(isUnlocked({ type: "meals", n: 1 }, { ...base, meals: 1 })).toBe(true);
    expect(isUnlocked({ type: "streak", kind: "log", n: 7 }, { ...base, bestStreak: { log: 6 } })).toBe(false);
    expect(isUnlocked({ type: "lift", match: "bench", lb: 100 }, { ...base, maxLiftLb: { bench: 100 } })).toBe(true);
  });
  it("gives no weight bonus for losing faster than max_loss_kg_week", () => {
    expect(isUnlocked({ type: "weight_drop", kg: 1 }, { ...base, weightDropKg: 1.2, lastWeekDropKg: 0.5 })).toBe(true);
    expect(isUnlocked({ type: "weight_drop", kg: 1 }, { ...base, weightDropKg: 1.2, lastWeekDropKg: 1.0 })).toBe(false);
  });
});
