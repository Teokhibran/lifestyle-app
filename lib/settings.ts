// Settings row shape, defaults (docs/03-data-model.md) and the patch schema.
import { z } from "zod";
import { WEEKDAY_KEYS, isValidTimeZone } from "./dates";
import { DEFAULT_REMINDERS, type Reminders } from "./reminders";

export const SESSION_TYPES = ["rest", "push", "pull", "legs", "upper", "lower", "cardio", "other"] as const;

export type Settings = {
  id: string;
  user_id: string;
  timezone: string;
  currency: string;
  rates: Record<string, number>;
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  sodium_mg_max: number | null;
  sat_fat_g_max: number | null;
  goal_weight_kg: number | null;
  start_weight_kg: number | null;
  height_cm: number | null;
  birth_year: number | null;
  water_bottle_ml: number | null;
  bottles_rest: number | null;
  bottles_gym: number | null;
  schedule: Partial<Record<(typeof WEEKDAY_KEYS)[number], string>>;
  sessions_per_week: number | null;
  cook_days: string[];
  reminders: Reminders;
  // v2
  display_name: string | null;
  max_loss_kg_week: number | null;
  theme: Theme;
  show_game_to_partner: boolean;
  game_sounds: boolean;
};

export const THEMES = ["bright", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
/** Cookie mirror of settings.theme so the root layout can paint the right palette without a DB read. */
export const THEME_COOKIE = "theme";

export function asTheme(v: unknown): Theme {
  return v === "dark" || v === "system" ? v : "bright";
}

export type Household = { id: string; weekly_budget: number | null; pantry_start: number | null };

/** New users start from Teo's numbers in docs/03; each person edits their own. */
export const DEFAULT_SETTINGS: Omit<Settings, "id" | "user_id"> = {
  timezone: "America/Chicago",
  currency: "USD",
  rates: { EUR: 1.08, IDR: 0.000061 },
  kcal: 1900,
  protein_g: 140,
  carbs_g: 210,
  fat_g: 55,
  fiber_g: 30,
  sodium_mg_max: 2300,
  sat_fat_g_max: 23,
  goal_weight_kg: 72,
  start_weight_kg: 78,
  height_cm: 173,
  birth_year: 1995,
  water_bottle_ml: 890,
  bottles_rest: 3,
  bottles_gym: 4,
  schedule: { sun: "rest", mon: "push", tue: "pull", wed: "legs", thu: "rest", fri: "upper", sat: "lower" },
  sessions_per_week: 5,
  cook_days: ["sun", "wed"],
  reminders: DEFAULT_REMINDERS,
  display_name: null,
  max_loss_kg_week: 0.7,
  theme: "bright",
  show_game_to_partner: true,
  game_sounds: false,
};

const num = z.number().finite().nonnegative().nullable();
const int = z.number().int().nonnegative().nullable();

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");

export const settingsPatch = z
  .object({
    timezone: z.string().refine(isValidTimeZone, "Unknown time zone"),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a 3-letter code like USD"),
    rates: z.record(
      z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use 3-letter codes"),
      z.number().finite().positive(),
    ),
    kcal: num,
    protein_g: num,
    carbs_g: num,
    fat_g: num,
    fiber_g: num,
    sodium_mg_max: num,
    sat_fat_g_max: num,
    goal_weight_kg: num,
    start_weight_kg: num,
    height_cm: int,
    birth_year: z.number().int().min(1900).max(2100).nullable(),
    water_bottle_ml: int,
    bottles_rest: int,
    bottles_gym: int,
    schedule: z.object({
      sun: z.enum(SESSION_TYPES),
      mon: z.enum(SESSION_TYPES),
      tue: z.enum(SESSION_TYPES),
      wed: z.enum(SESSION_TYPES),
      thu: z.enum(SESSION_TYPES),
      fri: z.enum(SESSION_TYPES),
      sat: z.enum(SESSION_TYPES),
    }),
    sessions_per_week: z.number().int().min(0).max(14).nullable(),
    cook_days: z.array(z.enum(WEEKDAY_KEYS)),
    reminders: z
      .object({
        weigh_in: z.object({ on: z.boolean(), day: z.enum(WEEKDAY_KEYS), time: hhmm }),
        food_log: z.object({ on: z.boolean(), time: hhmm }),
        start_week: z.object({ on: z.boolean(), day: z.enum(WEEKDAY_KEYS), time: hhmm }),
        cook: z.object({ on: z.boolean(), time: hhmm }),
      })
      .strict(),
    display_name: z.string().trim().max(40).nullable(),
    max_loss_kg_week: z.number().finite().min(0.1).max(2).nullable(),
    theme: z.enum(THEMES),
    show_game_to_partner: z.boolean(),
    game_sounds: z.boolean(),
    // Shared with the household.
    weekly_budget: num,
    pantry_start: z.number().finite().nullable(),
  })
  .partial()
  .strict();

export type SettingsPatch = z.infer<typeof settingsPatch>;
