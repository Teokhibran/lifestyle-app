import { describe, expect, it } from "vitest";
import { dueReminders, localNow } from "../reminders";

const sat = { date: "2026-11-21", weekday: "sat" as const };
const base = { reminders: null, cookDays: ["sun", "wed"], sentToday: new Set<string>(), weighedToday: false };

describe("dueReminders", () => {
  it("weigh-in from its time, for a few hours, unless already weighed in or sent", () => {
    expect(dueReminders({ ...base, now: { ...sat, time: "07:15" } }).map((d) => d.kind)).toEqual([]);
    expect(dueReminders({ ...base, now: { ...sat, time: "07:30" } }).map((d) => d.kind)).toEqual(["weigh_in"]);
    expect(dueReminders({ ...base, now: { ...sat, time: "10:29" } }).map((d) => d.kind)).toContain("weigh_in");
    expect(dueReminders({ ...base, now: { ...sat, time: "10:31" } }).map((d) => d.kind)).not.toContain("weigh_in");
    expect(dueReminders({ ...base, weighedToday: true, now: { ...sat, time: "08:00" } })).toEqual([]);
    expect(dueReminders({ ...base, sentToday: new Set(["weigh_in"]), now: { ...sat, time: "08:00" } })).toEqual([]);
  });

  it("Start week only on its day, cook only on cook days", () => {
    expect(dueReminders({ ...base, weighedToday: true, now: { ...sat, time: "10:00" } }).map((d) => d.kind)).toEqual(["start_week"]);
    expect(dueReminders({ ...base, weighedToday: true, now: { date: "2026-11-20", weekday: "fri", time: "10:00" } })).toEqual([]);
    const wed = dueReminders({ ...base, weighedToday: true, recipes: ["Chicken bowl", "Egg muffins"], now: { date: "2026-11-25", weekday: "wed", time: "16:05" } });
    expect(wed).toEqual([{ kind: "cook", title: "Cook day", body: "Today: Chicken bowl, Egg muffins.", url: "/plan" }]);
  });

  it("respects switches and custom times", () => {
    const r = { weigh_in: { on: false, day: "sat" as const, time: "07:30" }, food_log: { on: false, time: "20:30" }, start_week: { on: true, day: "sun" as const, time: "09:00" }, cook: { on: true, time: "18:00" } };
    expect(dueReminders({ ...base, reminders: r, now: { date: "2026-11-22", weekday: "sun", time: "09:10" } }).map((d) => d.kind)).toEqual(["start_week"]);
  });
});

describe("weekly weigh-in and the evening food reminder", () => {
  it("weigh-in only on its day", () => {
    const fri = { date: "2026-11-20", weekday: "fri" as const, time: "07:45" };
    expect(dueReminders({ ...base, now: fri }).map((d) => d.kind)).not.toContain("weigh_in");
    expect(dueReminders({ ...base, now: { ...sat, time: "07:45" } }).map((d) => d.kind)).toContain("weigh_in");
  });

  it("food reminder every evening with today's totals, skipped once dinner is logged", () => {
    const eve = { date: "2026-11-24", weekday: "tue" as const, time: "20:35" };
    const food = { dinnerLogged: false, kcal: 1265.4, protein_g: 99.1, kcalTarget: 1900, proteinTarget: 140 };
    expect(dueReminders({ ...base, now: eve, food })).toEqual([
      { kind: "food_log", title: "Log today's food", body: "So far: 1265 of 1900 kcal, 99 of 140 g protein. Protein quest 71%. Add what you ate.", url: "/log" },
    ]);
    expect(dueReminders({ ...base, now: eve, food: { ...food, dinnerLogged: true } })).toEqual([]);
    expect(dueReminders({ ...base, now: eve, food: { ...food, kcal: null } })[0].body).toBe("Nothing logged yet today. Protein quest 71%. Add what you ate.");
    expect(dueReminders({ ...base, now: { ...eve, time: "20:10" }, food })).toEqual([]);
  });

  it("old saved settings without a weigh-in day still work (Saturday)", () => {
    const old = { weigh_in: { on: true, time: "07:30" } } as never;
    expect(dueReminders({ ...base, reminders: old, now: { ...sat, time: "07:40" } }).map((d) => d.kind)).toContain("weigh_in");
  });
});

describe("localNow", () => {
  it("uses the timezone, not UTC", () => {
    const t = new Date("2026-11-22T03:30:00Z"); // Sat 21:30 in Chicago, Sun 04:30 in Madrid
    expect(localNow("America/Chicago", t)).toEqual({ date: "2026-11-21", time: "21:30", weekday: "sat" });
    expect(localNow("Europe/Madrid", t)).toEqual({ date: "2026-11-22", time: "04:30", weekday: "sun" });
  });
});
