// Per-serving numbers from ingredients (docs/11): saved foods first, the rest from Claude's per-100 g values.
import type { Ingredient, PerServing } from "./types";

export const KEYS = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "sat_fat_g", "sodium_mg"] as const;
type Key = (typeof KEYS)[number];
export type FoodLite = { id: string; name: string; aliases: string[]; serving: string | null; cost: number | null } & Partial<Record<Key, number | null>>;
export type Per100 = { name: string; per_100g: Partial<Record<Key, number | null>>; price_per_100g_usd?: number | null };

/** "1 scoop (31 g)" / "100 g" / "190g" → grams per serving. */
export function servingGrams(serving: string | null): number | null {
  if (!serving) return null;
  const m = serving.match(/(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
  return m ? Number(m[1]) : null;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export function matchFood(name: string, foods: FoodLite[]): FoodLite | null {
  const n = norm(name);
  for (const f of foods) {
    if (!servingGrams(f.serving)) continue;
    const names = [f.name, ...(f.aliases ?? [])].map(norm);
    if (names.some((x) => x === n || (x.length > 3 && (n.includes(x) || x.includes(n))))) return f;
  }
  return null;
}

/** Sums the recipe and divides by servings. A nutrient stays null when no ingredient had a value. */
export function perServing(ings: Ingredient[], servings: number, foods: FoodLite[], per100: Per100[], currency = "USD"): { per: PerServing; unknown: string[] } {
  const tot: Partial<Record<Key | "cost", number>> = {};
  const unknown: string[] = [];
  const add = (k: Key | "cost", v: number | null | undefined) => {
    if (v == null || !Number.isFinite(v)) return;
    tot[k] = (tot[k] ?? 0) + v;
  };
  for (const i of ings) {
    if (i.grams == null) {
      unknown.push(i.name);
      continue;
    }
    const f = i.food_id ? foods.find((x) => x.id === i.food_id) : matchFood(i.name, foods);
    const g = f ? servingGrams(f.serving) : null;
    if (f && g) {
      for (const k of KEYS) add(k, f[k] == null ? null : (f[k]! * i.grams) / g);
      add("cost", f.cost == null ? null : (f.cost * i.grams) / g);
      continue;
    }
    const c = per100.find((p) => norm(p.name) === norm(i.name));
    if (c) {
      for (const k of KEYS) add(k, c.per_100g[k] == null ? null : (c.per_100g[k]! * i.grams) / 100);
      add("cost", i.est_price ?? (c.price_per_100g_usd == null ? null : (c.price_per_100g_usd * i.grams) / 100));
    } else unknown.push(i.name);
  }
  const s = servings > 0 ? servings : 1;
  const per: PerServing = { currency };
  for (const k of [...KEYS, "cost"] as const) per[k] = tot[k] == null ? null : Math.round((tot[k]! / s) * (k === "cost" ? 100 : 10)) / (k === "cost" ? 100 : 10);
  return { per, unknown };
}

/** True when the source's stated kcal and the computed kcal differ by more than 15%. */
export function mismatch(stated: number | null | undefined, computed: number | null | undefined): boolean {
  if (!stated || !computed) return false;
  return Math.abs(computed - stated) / stated > 0.15;
}
