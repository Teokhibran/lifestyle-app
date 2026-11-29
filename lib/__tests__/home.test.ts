import { describe, expect, it } from "vitest";
import { kcalRange, levelFromXp, titleFor, xpToReach } from "../game/levels";
import { hourIn, nextMeal, share } from "../home";

describe("level curve", () => {
  it("follows round(250 * n^1.5)", () => {
    expect(xpToReach(1)).toBe(0);
    expect(xpToReach(2)).toBe(707);
    expect(xpToReach(10)).toBe(7906);
  });
  it("finds the level from total XP", () => {
    expect(levelFromXp(0)).toEqual({ level: 1, into: 0, span: 707 });
    expect(levelFromXp(707).level).toBe(2);
    expect(levelFromXp(706).level).toBe(1);
  });
  it("gives a title every 5 levels", () => {
    expect(titleFor(1)).toBe("Rookie");
    expect(titleFor(6)).toBe("Apprentice");
    expect(titleFor(99)).toBe("Legend");
  });
});

describe("kcal range", () => {
  it("is target -150/+100 with a floor of max(1200, target - 400)", () => {
    expect(kcalRange(1900)).toEqual({ low: 1750, high: 2000, floor: 1500 });
    expect(kcalRange(1500).floor).toBe(1200);
  });
});

describe("home helpers", () => {
  it("picks the next unlogged main meal for the time of day", () => {
    expect(nextMeal([], 8)).toBe("breakfast");
    expect(nextMeal([{ meal: "breakfast" }], 8)).toBe("lunch");
    expect(nextMeal([], 13)).toBe("lunch");
    expect(nextMeal([{ meal: "dinner" }], 19)).toBeNull();
    expect(nextMeal([{ meal: "snack" }], 19)).toBe("dinner");
  });
  it("clamps shares and treats unknowns as 0", () => {
    expect(share(50, 100)).toBe(0.5);
    expect(share(150, 100)).toBe(1);
    expect(share(null, 100)).toBe(0);
    expect(share(10, null)).toBe(0);
  });
  it("reads the local hour", () => {
    expect(hourIn("America/Chicago", new Date("2026-11-30T03:30:00Z"))).toBe(21);
  });
});
