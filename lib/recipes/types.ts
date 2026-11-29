// Recipe shapes (docs/03 v2).
export type Ingredient = { name: string; grams: number | null; qty_text: string; est_price?: number | null; currency?: string | null; approx: boolean; food_id?: string | null };
export type Step = { n: number; text: string; timer_sec: number | null };
export type PerServing = Partial<Record<"kcal" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g" | "sugar_g" | "sat_fat_g" | "sodium_mg", number | null>> & { cost?: number | null; currency?: string };
export type SourceType = "link" | "youtube" | "tiktok" | "instagram" | "video" | "photo" | "claude" | "manual" | "log" | "seed";
export type RecipeDraft = {
  title: string;
  servings: number;
  prep_min: number | null;
  cook_min: number | null;
  tags: string[];
  ingredients: Ingredient[];
  steps: Step[];
  per_serving: PerServing;
  source_type: SourceType;
  source_url: string | null;
  photo_url: string | null;
  photo_path?: string | null;
  changes: string[]; // every change made while reading/adapting (docs/11: the preview lists them)
  numbers_pending: boolean;
  stated?: PerServing | null; // what the source says per serving, for the 15% check
};
