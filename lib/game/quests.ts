// Daily quests (docs/10): three a day, weighted toward what's lagging this week (pure).
import { kcalRange } from "./levels";
import { allMeals, fiberHit, trained, type DayFacts, type Targets } from "./day";
import type { XpTable } from "./xp";

export type QuestKey = "protein" | "kcal" | "session" | "weigh_in" | "meals" | "fiber";
export type QuestDef = { key: QuestKey; title: string; xp: number; target: Record<string, unknown> };

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function pickQuests(o: {
  facts: Pick<DayFacts, "planned">;
  targets: Targets;
  weighDay: boolean;
  weekProteinDays: number;
  weekKcalDays: number;
  xp: XpTable;
}): QuestDef[] {
  const out: QuestDef[] = [];
  const { targets: t, xp } = o;
  if (o.facts.planned !== "rest") out.push({ key: "session", title: `Finish ${cap(o.facts.planned)} day`, xp: xp.workout.xp, target: { session: o.facts.planned } });
  if (o.weighDay) out.push({ key: "weigh_in", title: "Weigh in", xp: xp.weigh_in.xp, target: {} });
  const protein: QuestDef | null = t.protein_g ? { key: "protein", title: `Hit ${Math.round(t.protein_g)} g protein`, xp: xp.protein.xp, target: { g: t.protein_g } } : null;
  const kcal: QuestDef | null = t.kcal
    ? (() => {
        const r = kcalRange(t.kcal);
        return { key: "kcal" as const, title: `Stay in range (${r.low.toLocaleString("en-US")}-${r.high.toLocaleString("en-US")} kcal)`, xp: xp.kcal_range.xp, target: { low: r.low, high: r.high } };
      })()
    : null;
  // The one hit less often this week goes first.
  const food = o.weekProteinDays <= o.weekKcalDays ? [protein, kcal] : [kcal, protein];
  for (const q of food) if (q && out.length < 3) out.push(q);
  if (out.length < 3) out.push({ key: "meals", title: "Log breakfast, lunch and dinner", xp: xp.day_closed.xp, target: {} });
  if (out.length < 3 && t.fiber_g) out.push({ key: "fiber", title: `Get ${Math.round(t.fiber_g)} g fiber`, xp: xp.fiber.xp, target: { g: t.fiber_g } });
  return out.slice(0, 3);
}

/** 0..1 progress of a quest from the day's facts. */
export function questProgress(key: QuestKey, f: DayFacts, t: Targets): number {
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  switch (key) {
    case "protein":
      return t.protein_g ? clamp((f.protein ?? 0) / t.protein_g) : 0;
    case "fiber":
      return fiberHit(f, t) ? 1 : t.fiber_g ? clamp((f.fiber ?? 0) / t.fiber_g) : 0;
    case "kcal": {
      if (!t.kcal || f.kcal == null) return 0;
      const r = kcalRange(t.kcal);
      if (f.kcal > r.high) return 0;
      return f.kcal >= r.low ? 1 : clamp(f.kcal / r.low);
    }
    case "session":
      return trained(f) ? 1 : 0;
    case "weigh_in":
      return f.weighed ? 1 : 0;
    case "meals":
      return allMeals(f) ? 1 : ["breakfast", "lunch", "dinner"].filter((m) => f.meals.includes(m)).length / 3;
  }
}
