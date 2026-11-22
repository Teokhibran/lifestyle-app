import { describe, expect, it } from "vitest";
import { isEmptyDiff, proposalDiff } from "../proposal-diff";

const program = [
  { session_type: "lower", name: "Hack squat", sets: 3, rep_min: 8, rep_max: 12, active: true },
  { session_type: "lower", name: "Hip thrust", sets: 3, rep_min: 8, rep_max: 12, active: true },
  { session_type: "push", name: "Bench press", sets: 3, rep_min: 6, rep_max: 8, active: true },
  { session_type: "push", name: "Old lift", sets: 3, rep_min: 6, rep_max: 8, active: false },
];
const current = {
  settings: { kcal: 1900, protein_g: 140, schedule: { mon: "push", sat: "lower" } },
  program,
  sections: [{ key: "rules", body_md: "No pork." }],
};

describe("proposalDiff", () => {
  it("lists settings, added, removed and changed lifts, and changed sections", () => {
    const d = proposalDiff(current, {
      settings_patch: { protein_g: 150, kcal: 1900, schedule: { mon: "push", sat: "upper" } },
      exercises: [
        { session_type: "lower", name: "Hack squat", sets: 3, rep_min: 8, rep_max: 12 },
        { session_type: "lower", name: "Romanian deadlift", sets: 3, rep_min: 8, rep_max: 10 },
        { session_type: "push", name: "bench press", sets: 4, rep_min: 6, rep_max: 8 },
      ],
      blueprint_sections: [
        { key: "rules", body_md: "No pork.\n" },
        { key: "cooking", body_md: "Batch on Sunday." },
      ],
    });
    expect(d.settings).toEqual([
      { key: "protein_g", from: "140", to: "150" },
      { key: "schedule", from: "sat lower", to: "sat upper" },
    ]);
    expect(d.added).toEqual(["lower: Romanian deadlift 3 x 8-10"]);
    expect(d.removed).toEqual(["lower: Hip thrust"]);
    expect(d.changed).toEqual([{ name: "push: bench press", from: "3 x 6-8", to: "4 x 6-8" }]);
    expect(d.sections).toEqual(["cooking"]);
  });

  it("an empty exercise list leaves the program alone", () => {
    const d = proposalDiff(current, { settings_patch: {}, exercises: [], blueprint_sections: [] });
    expect(isEmptyDiff(d)).toBe(true);
  });
});
