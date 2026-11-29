// schema.org Recipe from a page's JSON-LD (docs/11: most recipe sites). Pure.
import { parseIngredientLine } from "./units";
import type { Ingredient, PerServing, Step } from "./types";

type Json = Record<string, unknown>;

export type JsonLdRecipe = {
  title: string;
  servings: number | null;
  prep_min: number | null;
  cook_min: number | null;
  image: string | null;
  ingredients: Ingredient[];
  steps: Step[];
  stated: PerServing | null;
  tags: string[];
};

export function findRecipe(html: string): JsonLdRecipe | null {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const b of blocks) {
    let data: unknown;
    try {
      data = JSON.parse(b.trim());
    } catch {
      continue;
    }
    const r = walk(data);
    if (r) return toRecipe(r);
  }
  return null;
}

function isRecipe(o: Json): boolean {
  const t = o["@type"];
  return t === "Recipe" || (Array.isArray(t) && t.includes("Recipe"));
}
function walk(d: unknown): Json | null {
  if (Array.isArray(d)) {
    for (const x of d) {
      const r = walk(x);
      if (r) return r;
    }
    return null;
  }
  if (d && typeof d === "object") {
    const o = d as Json;
    if (isRecipe(o)) return o;
    for (const k of ["@graph", "mainEntity", "itemListElement"]) {
      const r = o[k] ? walk(o[k]) : null;
      if (r) return r;
    }
  }
  return null;
}

/** ISO 8601 duration ("PT1H20M") → minutes. */
export function minutes(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = v.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!m) return null;
  const n = Number(m[1] ?? 0) * 1440 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
  return n || null;
}

const text = (v: unknown): string => (typeof v === "string" ? decode(v).replace(/<[^>]+>/g, "").trim() : "");
function decode(s: string): string {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}
function num(v: unknown): number | null {
  const m = String(v ?? "").match(/[\d.]+/);
  return m ? Number(m[0]) : null;
}

/** "45 seconds", "10 minutes", "1 hour" mentioned in a step → a timer. */
export function timerFrom(s: string): number | null {
  const m = s.match(/(\d+(?:\.\d+)?)(?:\s*(?:-|–|to)\s*(\d+(?:\.\d+)?))?\s*(hours?|hrs?|minutes?|mins?|seconds?|secs?)\b/i);
  if (!m) return null;
  const v = Number(m[2] ?? m[1]);
  const unit = m[3].toLowerCase();
  return Math.round(unit.startsWith("h") ? v * 3600 : unit.startsWith("s") ? v : v * 60);
}

function toRecipe(o: Json): JsonLdRecipe {
  const img = o.image;
  const image = typeof img === "string" ? img : Array.isArray(img) ? (typeof img[0] === "string" ? img[0] : text((img[0] as Json)?.url)) : img && typeof img === "object" ? text((img as Json).url) : null;
  const ingredients = ((o.recipeIngredient ?? o.ingredients ?? []) as unknown[]).map((l) => parseIngredientLine(text(l))).filter((i) => i.qty_text);
  const flat: string[] = [];
  const add = (x: unknown) => {
    if (typeof x === "string") flat.push(text(x));
    else if (Array.isArray(x)) x.forEach(add);
    else if (x && typeof x === "object") {
      const j = x as Json;
      if (j.itemListElement) add(j.itemListElement);
      else flat.push(text(j.text ?? j.name));
    }
  };
  add(o.recipeInstructions);
  const steps = flat.filter(Boolean).map((t, i) => ({ n: i + 1, text: t, timer_sec: timerFrom(t) }));
  const n = (o.nutrition ?? null) as Json | null;
  const stated: PerServing | null = n
    ? { kcal: num(n.calories), protein_g: num(n.proteinContent), carbs_g: num(n.carbohydrateContent), fat_g: num(n.fatContent), fiber_g: num(n.fiberContent), sugar_g: num(n.sugarContent), sodium_mg: num(n.sodiumContent) }
    : null;
  const y = Array.isArray(o.recipeYield) ? o.recipeYield[0] : o.recipeYield;
  const kw = typeof o.keywords === "string" ? o.keywords.split(",") : Array.isArray(o.keywords) ? (o.keywords as string[]) : [];
  return {
    title: text(o.name) || "Recipe",
    servings: num(y),
    prep_min: minutes(o.prepTime),
    cook_min: minutes(o.cookTime) ?? minutes(o.totalTime),
    image: image || null,
    ingredients,
    steps,
    stated,
    tags: kw.map((k) => k.trim().toLowerCase()).filter(Boolean).slice(0, 8),
  };
}

/** Readable text from HTML for the Claude fallback (≤ 8k chars). */
export function htmlToText(html: string, max = 8000): string {
  return decode(
    html
      .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|div|li|h\d|br|tr)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/[ \t]*\n[ \t\n]*/g, "\n")
    .trim()
    .slice(0, max);
}

export function metaContent(html: string, prop: string): string | null {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i");
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${prop}["']`, "i");
  const m = html.match(re) ?? html.match(re2);
  return m ? decode(m[1]) : null;
}
