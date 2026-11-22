// Shared shapes for the entries table (docs/03-data-model.md).

export const MEALS = ["breakfast", "lunch", "dinner", "snack", "grocery", "weight"] as const;
export type Meal = (typeof MEALS)[number];
export const FOOD_MEALS = ["breakfast", "lunch", "dinner", "snack"] as const;

export const SOURCES = ["home", "out", "grocery"] as const;
export type Source = (typeof SOURCES)[number];

// Nutrient columns in CSV order.
export const NUTRIENT_KEYS = [
  "kcal",
  "protein_g",
  "carbs_g",
  "fat_g",
  "fiber_g",
  "sugar_g",
  "sat_fat_g",
  "sodium_mg",
  "potassium_mg",
  "calcium_mg",
  "iron_mg",
  "magnesium_mg",
  "zinc_mg",
  "vit_a_mcg",
  "vit_c_mg",
  "vit_d_mcg",
  "b12_mcg",
  "folate_mcg",
] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export const NUTRIENT_LABELS: Record<NutrientKey, { label: string; unit: string }> = {
  kcal: { label: "Calories", unit: "kcal" },
  protein_g: { label: "Protein", unit: "g" },
  carbs_g: { label: "Carbs", unit: "g" },
  fat_g: { label: "Fat", unit: "g" },
  fiber_g: { label: "Fiber", unit: "g" },
  sugar_g: { label: "Sugar", unit: "g" },
  sat_fat_g: { label: "Sat fat", unit: "g" },
  sodium_mg: { label: "Sodium", unit: "mg" },
  potassium_mg: { label: "Potassium", unit: "mg" },
  calcium_mg: { label: "Calcium", unit: "mg" },
  iron_mg: { label: "Iron", unit: "mg" },
  magnesium_mg: { label: "Magnesium", unit: "mg" },
  zinc_mg: { label: "Zinc", unit: "mg" },
  vit_a_mcg: { label: "Vitamin A", unit: "mcg" },
  vit_c_mg: { label: "Vitamin C", unit: "mg" },
  vit_d_mcg: { label: "Vitamin D", unit: "mcg" },
  b12_mcg: { label: "B12", unit: "mcg" },
  folate_mcg: { label: "Folate", unit: "mcg" },
};

export type Nutrients = Record<NutrientKey, number | null>;

// The fields a CSV row or a manual edit carries (no ids or timestamps).
export type EntryFields = {
  legacy_id: string | null;
  date: string; // YYYY-MM-DD
  meal: Meal;
  item: string;
  qty: number | null;
  unit: string | null;
  source: Source | null;
  cost: number | null;
  currency: string | null;
  notes: string | null;
  approx: boolean;
} & Nutrients;

export type Entry = EntryFields & {
  id: string;
  user_id: string;
  household_id: string | null;
  seq: number;
  food_id: string | null;
  message_id: string | null;
  created_at: string;
  updated_at: string;
};

export const MEAL_LETTER: Record<Meal, string> = {
  breakfast: "B",
  lunch: "L",
  dinner: "D",
  snack: "S",
  grocery: "G",
  weight: "W",
};

export const KG_PER_LB = 0.45359237;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
