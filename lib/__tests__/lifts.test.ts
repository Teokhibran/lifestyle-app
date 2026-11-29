import { describe, expect, it } from "vitest";
import { isPR, liftLevel, restSeconds, topSet, volume } from "../game/lifts";

describe("lift records", () => {
  it("finds the top working set", () => {
    expect(topSet([{ weight: 94, reps: 8 }, { weight: 99, reps: 6 }, { weight: 135, reps: 3, is_warmup: true }])).toEqual({ weight: 99, reps: 6 });
    expect(topSet([{ weight: 60, reps: 8 }, { weight: 50, reps: 6 }], true)).toEqual({ weight: 50, reps: 6 });
    expect(topSet([{ weight: null, reps: 8 }])).toBeNull();
  });
  it("spots a PR (not on the first session)", () => {
    expect(isPR([], { weight: 94, reps: 8 })).toBe(false);
    expect(isPR([{ weight: 94, reps: 8 }], { weight: 99, reps: 8 })).toBe(true);
    expect(isPR([{ weight: 94, reps: 8 }], { weight: 94, reps: 9 })).toBe(true);
    expect(isPR([{ weight: 94, reps: 8 }], { weight: 94, reps: 8 })).toBe(false);
    expect(isPR([{ weight: 60, reps: 8 }], { weight: 50, reps: 8 }, true)).toBe(true);
  });
  it("levels a lift by new best weights", () => {
    expect(liftLevel([{ weight: 89, reps: 8 }, { weight: 94, reps: 8 }, { weight: 94, reps: 8 }, { weight: 99, reps: 6 }])).toBe(3);
    expect(liftLevel([])).toBe(1);
    expect(liftLevel([{ weight: 70, reps: 8 }, { weight: 60, reps: 8 }], true)).toBe(2);
  });
  it("rests longer on the first two lifts and counts volume", () => {
    expect([0, 1, 2].map(restSeconds)).toEqual([150, 150, 75]);
    expect(volume([{ weight: 100, reps: 5 }, { weight: 20, reps: 10, perSide: true }, { weight: 50, reps: 5, is_warmup: true }])).toBe(900);
  });
});
