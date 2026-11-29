import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { findRecipe, htmlToText, minutes, timerFrom } from "../recipes/jsonld";
import { flagsFor, rulesFrom } from "../recipes/rules";
import { hasIngredientLines, sourceOf, youtubeId } from "../recipes/sources";
import { parseIngredientLine, parseQty } from "../recipes/units";

const fx = (f: string) => readFileSync(join(__dirname, "fixtures", f), "utf8");

describe("JSON-LD recipes", () => {
  it("reads a @graph recipe with HowToSteps and nutrition", () => {
    const r = findRecipe(fx("recipe-graph.html"))!;
    expect(r.title).toBe("Easy Chicken Chili");
    expect(r.servings).toBe(4);
    expect(r.prep_min).toBe(10);
    expect(r.cook_min).toBe(35);
    expect(r.image).toBe("https://example.com/chili.jpg");
    expect(r.ingredients).toHaveLength(6);
    expect(r.ingredients[0]).toMatchObject({ name: "chicken breast", grams: 680, approx: false });
    expect(r.steps[1]).toMatchObject({ n: 2, timer_sec: 360 });
    expect(r.steps[2].timer_sec).toBe(1500);
    expect(r.stated).toMatchObject({ kcal: 410, protein_g: 45 });
    expect(r.tags).toContain("high protein");
  });
  it("reads an array with an ImageObject and a plain-text method", () => {
    const r = findRecipe(fx("recipe-array.html"))!;
    expect(r.title).toBe("Pork Fried Rice");
    expect(r.image).toBe("https://example.com/rice.jpg");
    expect(r.cook_min).toBe(25);
    expect(r.steps).toHaveLength(1);
    expect(r.ingredients[1]).toMatchObject({ name: "bacon", grams: 113 });
  });
  it("reads HowToSections and decodes entities", () => {
    const r = findRecipe(fx("recipe-sections.html"))!;
    expect(r.title).toBe("Greek Yogurt Chia Pudding & Berries");
    expect(r.servings).toBe(3);
    expect(r.steps.map((s) => s.text)).toEqual(["Stir everything together.", "Chill for 2 hours."]);
    expect(r.steps[1].timer_sec).toBe(7200);
  });
  it("returns null without recipe data, and strips pages to text", () => {
    expect(findRecipe("<html><body>no data</body></html>")).toBeNull();
    expect(htmlToText("<p>Hi&amp;bye</p><script>x()</script><p>two</p>")).toBe("Hi&bye\ntwo");
    expect(minutes("PT1H20M")).toBe(80);
    expect(timerFrom("bake for 1 hour")).toBe(3600);
  });
});

describe("units", () => {
  it("parses amounts", () => {
    expect(parseQty("1 1/2")).toBe(1.5);
    expect(parseQty("½")).toBe(0.5);
    expect(parseQty("2-3")).toBe(2.5);
  });
  it("turns lines into grams", () => {
    expect(parseIngredientLine("200 g chicken breast")).toMatchObject({ name: "chicken breast", grams: 200, approx: false });
    expect(parseIngredientLine("1 tbsp olive oil")).toMatchObject({ grams: 13.5, approx: true });
    expect(parseIngredientLine("2 eggs")).toMatchObject({ name: "eggs", grams: 100, approx: true });
    expect(parseIngredientLine("1 cup plain Greek yogurt")).toMatchObject({ grams: 247, approx: true });
    expect(parseIngredientLine("salt to taste")).toMatchObject({ grams: null });
  });
});

describe("rules", () => {
  const teo = rulesFrom("- No pork (also check bacon, ham).\n- No rice (no rice cooker). Instead of 60 g dry rice: 250 g sweet potato, or 1 tortilla + 20 g mozzarella, about the same kcal (Nov 1).");
  const her = rulesFrom("- Likes spicy food.");
  it("flags pork and Teo's rice swap", () => {
    expect(teo).toEqual({ noPork: true, riceSwap: "250 g sweet potato, or 1 tortilla + 20 g mozzarella" });
    const f = flagsFor([{ name: "cooked rice" }, { name: "bacon" }, { name: "rice vinegar" }, { name: "eggs" }], teo);
    expect(f).toEqual([
      { ingredient: "cooked rice", rule: "rice", swap: "250 g sweet potato, or 1 tortilla + 20 g mozzarella" },
      { ingredient: "bacon", rule: "pork", swap: "turkey bacon" },
    ]);
  });
  it("shows nothing for a person without those rules", () => {
    expect(flagsFor([{ name: "cooked rice" }, { name: "bacon" }], her)).toEqual([]);
  });
});

describe("sources", () => {
  it("knows the link kinds", () => {
    expect(sourceOf("https://youtu.be/abc123xyz")).toBe("youtube");
    expect(sourceOf("https://www.tiktok.com/@a/video/1")).toBe("tiktok");
    expect(sourceOf("https://www.instagram.com/reel/x/")).toBe("instagram");
    expect(sourceOf("https://www.budgetbytes.com/chili")).toBe("link");
    expect(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youtubeId("https://youtube.com/shorts/abcdef123")).toBe("abcdef123");
  });
  it("spots captions with ingredients", () => {
    expect(hasIngredientLines("Best chili!\n- 500 g chicken\n- 1 can beans\n- 2 tbsp oil")).toBe(true);
    expect(hasIngredientLines("So good 😍 #chili")).toBe(false);
  });
});

import { matchFood, mismatch, perServing, servingGrams } from "../recipes/nutrition";

describe("recipe nutrition", () => {
  const foods = [
    { id: "f1", name: "Chicken breast (raw)", aliases: ["chicken breast"], serving: "100 g", cost: 0.6, kcal: 120, protein_g: 22.5, fat_g: 2.6 },
    { id: "f2", name: "Whey", aliases: [], serving: "1 scoop (31 g)", cost: 0.82, kcal: 120, protein_g: 24 },
  ];
  it("reads serving grams and matches saved foods", () => {
    expect(servingGrams("1 scoop (31 g)")).toBe(31);
    expect(matchFood("chicken breast", foods)?.id).toBe("f1");
    expect(matchFood("tofu", foods)).toBeNull();
  });
  it("sums per serving from saved foods and Claude's per-100 g", () => {
    const { per, unknown } = perServing(
      [
        { name: "chicken breast", grams: 800, qty_text: "800 g", approx: false },
        { name: "kidney beans", grams: 400, qty_text: "1 can", approx: true },
        { name: "salt", grams: null, qty_text: "to taste", approx: true },
      ],
      4,
      foods,
      [{ name: "kidney beans", per_100g: { kcal: 127, protein_g: 8.7, fiber_g: 6.4 }, price_per_100g_usd: 0.3 }],
    );
    expect(per).toMatchObject({ kcal: 367, protein_g: 53.7, fiber_g: 6.4, cost: 1.5 });
    expect(per.sodium_mg).toBeNull();
    expect(unknown).toEqual(["salt"]);
  });
  it("flags a >15% gap with the source", () => {
    expect(mismatch(410, 480)).toBe(true);
    expect(mismatch(410, 440)).toBe(false);
  });
});
