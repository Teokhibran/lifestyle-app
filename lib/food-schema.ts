// Zod schemas for Saved foods (per serving).
import { z } from "zod";
import { NUTRIENT_KEYS } from "./entries";

const n = z.number().finite().nullable();
const nutrientShape = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, n])) as Record<
  (typeof NUTRIENT_KEYS)[number],
  typeof n
>;

export const foodPatch = z
  .object({
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Slug: lowercase words joined by -"),
    name: z.string().trim().min(1, "Name is empty"),
    serving: z
      .string()
      .trim()
      .transform((s) => (s === "" ? null : s))
      .nullable(),
    aliases: z.array(z.string().trim().min(1)).max(20),
    cost: n,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .transform((s) => (s === "" ? null : s))
      .nullable(),
    source_default: z.enum(["home", "out"]).nullable(),
    ...nutrientShape,
  })
  .partial()
  .strict();

export const foodCreate = foodPatch.required({ slug: true, name: true });

/** "Greek yogurt, plain" → "greek-yogurt-plain" */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** An entry row from a saved food: per-serving numbers x servings. Unknown stays null. */
export function entryFromFood<F extends Record<string, unknown>>(
  food: F & { id: string; name: string; serving: string | null; cost: number | null; currency: string | null; source_default: string | null },
  servings: number,
) {
  const scale = (v: unknown) => (v == null ? null : Math.round(Number(v) * servings * 100) / 100);
  const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, scale(food[k])]));
  return {
    item: food.name,
    qty: servings,
    unit: "serving",
    notes: food.serving ? `${servings} x ${food.serving}` : null,
    source: (food.source_default ?? "home") as "home" | "out",
    cost: scale(food.cost),
    currency: food.currency,
    approx: false,
    food_id: food.id,
    ...nutrients,
  };
}
