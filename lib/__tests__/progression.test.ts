import { describe, expect, it } from "vitest";
import { matchExercise, normName } from "../exercise-match";
import { nextTarget, setsText, stepIn, type ProgExercise, type SetLog } from "../progression";
import { trainDays } from "../server/training";

const bench: ProgExercise = { sets: 3, rep_min: 6, rep_max: 8, step: 5, step_unit: "lb" };
const s = (weight: number, ...reps: number[]): SetLog[] => reps.map((r) => ({ weight, reps: r, unit: "lb" }));

describe("nextTarget", () => {
  it("every set at the top of the range -> add the smallest step (bench 94x8,8,8 -> 99)", () => {
    const t = nextTarget(bench, s(94, 8, 8, 8));
    expect(t.flag).toBe("up");
    expect(t.next_weight).toBe(99);
    expect(t.next_reps_text).toBe("99 x 6-8");
    expect(t.sets_done).toBe("94 x 8, 8, 8");
    expect(t.best).toEqual({ weight: 94, reps: 8, unit: "lb" });
  });

  it("in range but not all at the top -> keep the weight and fill the reps", () => {
    const t = nextTarget(bench, s(94, 8, 8, 5));
    expect(t.flag).toBe("build");
    expect(t.next_weight).toBe(94);
    expect(t.next_reps_text).toBe("8-8-8 at 94");
  });

  it("too few sets at the top does not count as done", () => {
    expect(nextTarget(bench, s(94, 8, 8)).flag).toBe("build");
  });

  it("missed reps two sessions running -> hold", () => {
    const t = nextTarget(bench, s(99, 6, 5, 4), [{ sets: s(99, 6, 5, 5) }]);
    expect(t.flag).toBe("hold");
    expect(t.next_weight).toBe(99);
  });

  it("third miss in a row -> drop about 10%, rounded to the step", () => {
    const t = nextTarget(bench, s(99, 5, 5, 4), [{ sets: s(99, 6, 5, 5) }, { sets: s(99, 5, 5, 5) }]);
    expect(t.flag).toBe("drop");
    expect(t.next_weight).toBe(90); // 89.1 -> nearest 5
  });

  it("a miss after a different weight starts the count again", () => {
    const t = nextTarget(bench, s(99, 5, 5, 4), [{ sets: s(94, 8, 8, 8) }]);
    expect(t.flag).toBe("build");
  });

  it("ignores warm-up sets", () => {
    const t = nextTarget(bench, [{ weight: 45, reps: 10, unit: "lb", is_warmup: true }, ...s(94, 8, 8, 8)]);
    expect(t.next_weight).toBe(99);
    expect(t.sets_done).toBe("94 x 8, 8, 8");
  });

  it("assisted pull-up: less assist is progress", () => {
    const pullup: ProgExercise = { sets: 3, rep_min: 6, rep_max: 10, step: 10, step_unit: "lb", assisted: true };
    const t = nextTarget(pullup, s(120, 10, 10, 10));
    expect(t.flag).toBe("up");
    expect(t.next_weight).toBe(110);
  });

  it("kg logs use the step converted from lb", () => {
    expect(stepIn(bench, "kg")).toBeCloseTo(2.27, 2);
    const t = nextTarget(bench, [8, 8, 8].map((r) => ({ weight: 40, reps: r, unit: "kg" })));
    expect(t.next_weight).toBe(42.3);
  });

  it("no working sets -> new, nothing to suggest", () => {
    expect(nextTarget(bench, []).flag).toBe("new");
  });

  it("describes mixed weights", () => {
    expect(setsText([...s(90, 10), ...s(94, 8, 7)])).toBe("90 x 10, 94 x 8, 7");
  });
});

describe("matchExercise", () => {
  const program = [
    { id: "bench", name: "Bench press", session_type: "push", aliases: ["barbell bench press"], substitutions: [] },
    { id: "sp", name: "Seated dumbbell shoulder press", session_type: "push", aliases: ["db shoulder press"], substitutions: ["Shoulder press machine"] },
    { id: "lat1", name: "Cable or machine lateral raise", session_type: "push", aliases: ["lateral raise"], substitutions: ["Lateral raise machine"] },
    { id: "lat2", name: "Dumbbell or machine lateral raise", session_type: "upper", aliases: [], substitutions: ["Lateral raise machine"] },
    { id: "rdl", name: "Romanian deadlift", session_type: "legs", aliases: ["rdl"], substitutions: ["Deadlift"] },
    { id: "old", name: "Old lift", session_type: "push", aliases: [], substitutions: [], active: false },
  ];

  it("matches names, aliases and substitutions, ignoring case and punctuation", () => {
    expect(matchExercise("bench", program)?.exercise.id).toBe("bench"); // short names people type
    expect(matchExercise("Bench Press", program)).toMatchObject({ exercise: { id: "bench" }, via: "name" });
    expect(matchExercise("Barbell bench press", program)?.via).toBe("alias");
    expect(matchExercise("shoulder press machine", program)).toMatchObject({ exercise: { id: "sp" }, via: "substitution" });
    expect(matchExercise("RDL", program)?.exercise.id).toBe("rdl");
  });

  it("prefers today's session when two slots fit", () => {
    expect(matchExercise("lateral raise machine", program, "upper")?.exercise.id).toBe("lat2");
    expect(matchExercise("lateral raise machine", program, "push")?.exercise.id).toBe("lat1");
  });

  it("fuzzy-matches Hevy style names and skips inactive lifts", () => {
    expect(matchExercise("Bench Press (Barbell)", program)?.exercise.id).toBe("bench");
    expect(matchExercise("Shoulder Press (Machine)", program)?.exercise.id).toBe("sp");
    expect(matchExercise("Old lift", program)).toBeNull();
    expect(matchExercise("Zumba", program)).toBeNull();
  });

  it("normalises short forms", () => {
    expect(normName("DB Shoulder Presses")).toBe("dumbbell shoulder press");
  });
});

describe("trainDays", () => {
  const schedule = { sun: "rest", mon: "push", tue: "pull", wed: "legs", thu: "rest", fri: "upper", sat: "lower" };
  const w = (date: string, status: string, session_type = "push") => ({ id: date + status, date, session_type, status, notes: null, set_count: 0 });
  it("marks done, skipped, missed, upcoming and rest days", () => {
    const days = trainDays("2026-11-22", "2026-11-25", schedule, [w("2026-11-23", "done"), w("2026-11-25", "skipped", "legs")]);
    expect(days.map((d) => `${d.planned}:${d.state}`)).toEqual([
      "rest:rest",
      "push:done",
      "pull:missed",
      "legs:skipped",
      "rest:rest",
      "upper:upcoming",
      "lower:upcoming",
    ]);
  });
});
