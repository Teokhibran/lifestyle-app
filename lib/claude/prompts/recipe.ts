// Prompts for the cookbook's Claude calls (docs/04 v2). Haiku, one tool each, short.
export function extractPrompt(o: { sourceKind: string; url: string | null; title?: string | null }): string {
  return `You read one recipe from a ${o.sourceKind}${o.url ? ` (${o.url})` : ""} and save it with save_recipe_draft.
- Use only what the source says. Grams for the whole recipe; when an amount isn't in grams, estimate grams and set approx true.
- Steps: short, numbered, in the source's order; add timer_sec when a time is given.
- Servings: as stated, else your best guess from the amounts.
- If there is no recipe in the material, save a draft with an empty ingredients list.${o.title ? `\nTitle hint: ${o.title}` : ""}`;
}

export function nutritionPrompt(): string {
  return `Give nutrition per 100 g for each ingredient with ingredient_nutrition. Typical values (USDA style), raw weight unless the name says cooked or canned/drained. Null for anything you don't know; never 0 for unknown. Add a typical US grocery price per 100 g when you can.`;
}

export function ideasPrompt(o: { request: string; rules: string; gap: string; budget: string; pantry: string[]; avoid: string[] }): string {
  return `Write 3 new recipe ideas with recipe_ideas for someone with a kitchen scale (grams).
Request: ${o.request}
Their rules: ${o.rules || "none given"}
Gap to today's target: ${o.gap}
Budget per serving: ${o.budget}
${o.pantry.length ? `Use up if it fits: ${o.pantry.join(", ")}\n` : ""}Don't repeat: ${o.avoid.join("; ") || "-"}
Cheap, high protein, short steps. Per-serving estimates for kcal, protein_g, carbs_g, fat_g, fiber_g and cost (USD).`;
}
