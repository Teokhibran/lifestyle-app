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
    const r = { weigh_in: { on: false, time: "07:30" }, start_week: { on: true, day: "sun" as const, time: "09:00" }, cook: { on: true, time: "18:00" } };
    expect(dueReminders({ ...base, reminders: r, now: { date: "2026-11-22", weekday: "sun", time: "09:10" } }).map((d) => d.kind)).toEqual(["start_week"]);
  });
});

describe("localNow", () => {
  it("uses the timezone, not UTC", () => {
    const t = new Date("2026-11-22T03:30:00Z"); // Sat 21:30 in Chicago, Sun 04:30 in Madrid
    expect(localNow("America/Chicago", t)).toEqual({ date: "2026-11-21", time: "21:30", weekday: "sat" });
    expect(localNow("Europe/Madrid", t)).toEqual({ date: "2026-11-22", time: "04:30", weekday: "sun" });
  });
});
