// Zod for recipe bodies (saving a draft, manual entry, edits).
import { z } from "zod";

const n = z.number().finite().nullable().optional();
export const ingredientIn = z.object({
  name: z.string().trim().min(1).max(120),
  grams: z.number().finite().nonnegative().nullable(),
  qty_text: z.string().max(160).default(""),
  est_price: n,
  currency: z.string().max(3).nullable().optional(),
  approx: z.boolean().default(false),
  food_id: z.string().uuid().nullable().optional(),
});
export const stepIn = z.object({ n: z.number().int().min(1), text: z.string().trim().min(1).max(1200), timer_sec: z.number().int().min(0).max(86400).nullable() });
export const recipeIn = z.object({
  title: z.string().trim().min(1).max(160),
  servings: z.number().positive().max(100),
  prep_min: z.number().int().min(0).max(1440).nullable().optional(),
  cook_min: z.number().int().min(0).max(2880).nullable().optional(),
  tags: z.array(z.string().trim().toLowerCase().max(30)).max(12).default([]),
  ingredients: z.array(ingredientIn).max(60),
  steps: z.array(stepIn).max(60),
  per_serving: z.record(z.string(), z.union([z.number().finite(), z.string().max(3), z.null()])).default({}),
  source_type: z.enum(["link", "youtube", "tiktok", "instagram", "video", "photo", "claude", "manual", "log", "seed"]).default("manual"),
  source_url: z.string().url().max(2000).nullable().optional(),
  photo_url: z.string().url().max(2000).nullable().optional(),
  photo_path: z.string().max(300).nullable().optional(),
  changes: z.array(z.string().max(400)).max(20).default([]),
  numbers_pending: z.boolean().default(false),
});
export type RecipeIn = z.infer<typeof recipeIn>;
