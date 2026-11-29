// Cleans a draft from JSON-LD or Claude: grams filled where a line can be read, steps renumbered with timers.
import { timerFrom } from "./jsonld";
import type { Ingredient, Step } from "./types";
import { parseIngredientLine } from "./units";

export type DraftIn = { title: string; servings: number; prep_min?: number | null; cook_min?: number | null; tags?: string[]; ingredients: Ingredient[]; steps: Step[]; notes?: string };

export function tidyDraft<T extends DraftIn>(d: T): T {
  const ingredients = (d.ingredients ?? []).map((i) => {
    if (i.grams != null) return { ...i, name: i.name.toLowerCase().trim(), approx: !!i.approx };
    const p = parseIngredientLine(i.qty_text || i.name);
    return { ...i, name: (i.name || p.name).toLowerCase().trim(), grams: p.grams, approx: true };
  });
  const steps = (d.steps ?? []).map((s, k) => ({ n: k + 1, text: s.text, timer_sec: s.timer_sec ?? timerFrom(s.text) }));
  return { ...d, servings: d.servings > 0 ? d.servings : 1, ingredients, steps, tags: (d.tags ?? []).map((t) => t.toLowerCase()) };
}
