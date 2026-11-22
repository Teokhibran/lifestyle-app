import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  isIsoMonth,
  monthGrid,
  monthLabel,
  dayLabel,
  isIsoDate,
  todayIn,
  weekDays,
  weekLabel,
  weekStart,
  weekdayKey,
} from "../dates";

describe("weekStart", () => {
  it("returns the Sunday for every weekday of the week of Nov 8, 2026", () => {
    for (const d of ["08", "09", "10", "11", "12", "13", "14"]) {
      expect(weekStart(`2026-11-${d}`)).toBe("2026-11-08");
    }
    expect(weekStart("2026-11-15")).toBe("2026-11-15");
    expect(weekStart("2026-11-07")).toBe("2026-11-01");
  });

  it("crosses month and year ends", () => {
    expect(weekStart("2026-12-02")).toBe("2026-11-29"); // Wed
    expect(weekStart("2027-01-01")).toBe("2026-12-27"); // Fri
    expect(weekStart("2027-01-02")).toBe("2026-12-27"); // Sat
    expect(weekStart("2027-01-03")).toBe("2027-01-03"); // Sun
    expect(weekStart("2028-03-01")).toBe("2028-02-27"); // leap year
  });

  it("is not moved by DST changes", () => {
    // US DST ends Nov 1, 2026; EU DST ends Oct 25, 2026; both start in March 2027.
    expect(weekStart("2026-11-01")).toBe("2026-11-01");
    expect(weekStart("2026-11-02")).toBe("2026-11-01");
    expect(weekStart("2026-10-26")).toBe("2026-10-25");
    expect(weekStart("2027-03-14")).toBe("2027-03-14");
    expect(weekStart("2027-03-29")).toBe("2027-03-28");
  });
});

describe("todayIn", () => {
  it("uses the local calendar date, not UTC", () => {
    // 2026-11-15 04:30 UTC is still Nov 14 in Chicago (UTC-6) but Nov 15 in Madrid (UTC+1).
    const t = new Date("2026-11-15T04:30:00Z");
    expect(todayIn("America/Chicago", t)).toBe("2026-11-14");
    expect(todayIn("Europe/Madrid", t)).toBe("2026-11-15");
  });

  it("handles the DST switch nights", () => {
    // Chicago falls back at 2026-11-01 07:00 UTC (02:00 CDT -> 01:00 CST).
    expect(todayIn("America/Chicago", new Date("2026-11-01T04:59:00Z"))).toBe("2026-10-31");
    expect(todayIn("America/Chicago", new Date("2026-11-01T05:00:00Z"))).toBe("2026-11-01");
    expect(todayIn("America/Chicago", new Date("2026-11-02T05:59:00Z"))).toBe("2026-11-01");
    expect(todayIn("America/Chicago", new Date("2026-11-02T06:00:00Z"))).toBe("2026-11-02");
    // Madrid springs forward 2027-03-28 01:00 UTC.
    expect(todayIn("Europe/Madrid", new Date("2027-03-27T22:59:00Z"))).toBe("2027-03-27");
    expect(todayIn("Europe/Madrid", new Date("2027-03-27T23:00:00Z"))).toBe("2027-03-28");
    expect(todayIn("Europe/Madrid", new Date("2027-03-28T21:59:00Z"))).toBe("2027-03-28");
    expect(todayIn("Europe/Madrid", new Date("2027-03-28T22:00:00Z"))).toBe("2027-03-29");
  });
});

describe("helpers", () => {
  it("weekDays lists Sunday to Saturday", () => {
    expect(weekDays("2026-12-27")).toEqual([
      "2026-12-27",
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });

  it("weekdayKey", () => {
    expect(weekdayKey("2026-11-08")).toBe("sun");
    expect(weekdayKey("2026-11-11")).toBe("wed");
    expect(weekdayKey("2026-11-14")).toBe("sat");
  });

  it("addDays across years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("isIsoDate rejects bad dates", () => {
    expect(isIsoDate("2026-11-14")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("11/14/2026")).toBe(false);
  });

  it("labels", () => {
    expect(weekLabel("2026-11-14")).toBe("Week of Nov 8");
    expect(dayLabel("2026-11-14")).toBe("Sat, Nov 14");
  });
});

describe("month helpers", () => {
  it("adds months across year ends", () => {
    expect(addMonths("2026-11", 2)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
  });
  it("labels and validates months", () => {
    expect(monthLabel("2026-11")).toBe("November 2026");
    expect(isIsoMonth("2026-11")).toBe(true);
    expect(isIsoMonth("2026-13")).toBe(false);
  });
  it("builds a Sunday-first grid of whole weeks", () => {
    const g = monthGrid("2026-11"); // Nov 1 2026 is a Sunday, 30 days
    expect(g[0]).toBe("2026-11-01");
    expect(g.length).toBe(35);
    expect(g[29]).toBe("2026-11-30");
    expect(g[30]).toBeNull();
    const feb = monthGrid("2028-02"); // leap year, Feb 1 2028 is a Tuesday
    expect(feb.slice(0, 3)).toEqual([null, null, "2028-02-01"]);
    expect(feb.filter(Boolean).length).toBe(29);
  });
});
