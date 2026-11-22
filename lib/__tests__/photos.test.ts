import { describe, expect, it } from "vitest";
import { groceryDate } from "../dates";
import { fitWithin } from "../image";

describe("groceryDate", () => {
  it("dates a trip for next week on the coming Sunday", () => {
    expect(groceryDate("2026-11-21", true)).toBe("2026-11-22"); // Sat -> next day
    expect(groceryDate("2026-11-18", true)).toBe("2026-11-22"); // Wed -> coming Sun
    expect(groceryDate("2026-11-28", true)).toBe("2026-11-29"); // across month end
    expect(groceryDate("2026-12-26", true)).toBe("2026-12-27");
  });
  it("keeps the trip day otherwise", () => {
    expect(groceryDate("2026-11-21", false)).toBe("2026-11-21");
  });
});

describe("fitWithin", () => {
  it("shrinks the long side to 1600 px and keeps the shape", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3024, 4032)).toEqual({ width: 1200, height: 1600 });
  });
  it("never enlarges small images", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });
});
