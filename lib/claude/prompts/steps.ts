// Prompt for the "Steps" button on a recipe card: the full method, once, stored on the plan.
export function stepsPrompt(recipe: {
  name: string;
  portions?: number | null;
  ingredients?: string[];
  kcal_per?: number | null;
  protein_per?: number | null;
}, notes: string): { system: string; user: string } {
  return {
    system: `You write cooking steps for one batch recipe, for someone with a kitchen scale and a few containers, reading on a phone.
Plain words. Numbered steps, each one short: pan or pot, heat level, order, times, and how to tell it's done. Grams for ingredients, spoons or pieces for small things. Start with an ingredients list, end with how to store and portion it (portions by weight). No intro, no tips section, no pork, no rice cooker.
Their notes:
${notes}`,
    user: `Recipe: ${recipe.name}${recipe.portions ? `, ${recipe.portions} portions` : ""}${
      recipe.kcal_per ? `, about ${recipe.kcal_per} kcal and ${recipe.protein_per ?? "?"} g protein per portion` : ""
    }.${recipe.ingredients?.length ? `\nIngredients planned: ${recipe.ingredients.join("; ")}` : ""}`,
  };
}
