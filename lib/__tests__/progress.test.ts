import { describe, expect, it } from "vitest";
import { liftSeries, niceTicks, weeklyWeights } from "../progress";

describe("weeklyWeights", () => {
  it("averages weigh-ins per Sunday week, oldest first, skipping unknowns", () => {
    expect(
      weeklyWeights([
        { date: "2026-11-14", kg: 74.4 },
        { date: "2026-11-02", kg: 75.3 },
        { date: "2026-11-03", kg: 74.8 },
        { date: "2026-11-01", kg: 77.1 },
        { date: "2026-11-10", kg: null },
      ]),
    ).toEqual([
      { week_start: "2026-11-01", avg: 75.7, count: 3, min: 74.8, max: 77.1 },
      { week_start: "2026-11-08", avg: 74.4, count: 1, min: 74.4, max: 74.4 },
    ]);
  });
});

describe("liftSeries", () => {
  const program = [
    { id: "bench", name: "Bench press", assisted: false },
    { id: "pu", name: "Pull-up", assisted: true },
  ];
  const set = (workout_id: string, date: string, exercise_id: string, exercise_name: string, weight: number, reps: number, is_warmup = false) => ({
    workout_id, date, exercise_id, exercise_name, weight, reps, unit: "lb", is_warmup,
  });
  it("one point per session: top weight and best reps at it; warm-ups ignored; versions kept apart", () => {
    const s = liftSeries(
      [
        set("w1", "2026-11-11", "bench", "Bench press", 45, 10, true),
        set("w1", "2026-11-11", "bench", "Bench press", 94, 8),
        set("w1", "2026-11-11", "bench", "Bench press", 94, 5),
        set("w2", "2026-11-23", "bench", "Bench press", 99, 6),
        set("w2", "2026-11-23", "bench", "Chest press machine", 70, 10),
        set("w3", "2026-11-08", "pu", "Assisted pull-up machine", 120, 5),
        set("w3", "2026-11-08", "pu", "Assisted pull-up machine", 110, 3),
      ],
      program,
    );
    const bench = s.find((x) => x.done_as === "Bench press")!;
    expect(bench.points).toEqual([
      { date: "2026-11-11", weight: 94, reps: 8, unit: "lb" },
      { date: "2026-11-23", weight: 99, reps: 6, unit: "lb" },
    ]);
    expect(s.find((x) => x.done_as === "Chest press machine")?.name).toBe("Bench press");
    expect(s.find((x) => x.name === "Pull-up")?.points).toEqual([{ date: "2026-11-08", weight: 110, reps: 3, unit: "lb" }]);
  });
});

describe("niceTicks", () => {
  it("round steps covering the range", () => {
    expect(niceTicks(72, 77.1, 4)).toEqual([72, 74, 76, 78]);
    expect(niceTicks(84, 99)).toEqual([80, 85, 90, 95, 100]);
    expect(niceTicks(50, 50).length).toBeGreaterThan(1);
    const t = niceTicks(74.4, 75.3, 4); // a weigh-in above the last round tick must still fit
    expect(t[0]).toBeLessThanOrEqual(74.4);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(75.3);
  });
});
