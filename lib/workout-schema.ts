// Zod schemas for workouts (Claude's log_workout tool and the manual form) and program exercises.
import { z } from "zod";
import { isIsoDate } from "./dates";

export const SESSION_KINDS = ["push", "pull", "legs", "upper", "lower", "cardio", "other"] as const;

const text = z
  .string()
  .trim()
  .max(2000)
  .transform((s) => (s === "" ? null : s))
  .nullable()
  .optional();

export const workoutInput = z.object({
  date: z.string().refine(isIsoDate, "date must be YYYY-MM-DD"),
  session_type: z.enum(SESSION_KINDS),
  status: z.enum(["done", "skipped", "moved"]),
  duration_min: z.number().int().min(0).max(600).nullable().optional(),
  notes: text,
  raw_text: z.string().trim().max(4000).nullable().optional(),
  planned_type: z.string().max(20).nullable().optional(),
  sets: z
    .array(
      z.object({
        exercise_name: z.string().trim().min(1).max(100),
        set_no: z.number().int().min(1).max(50).optional(),
        weight: z.number().finite().min(0).max(2000).nullable(),
        unit: z.enum(["lb", "kg"]).nullable().optional(),
        reps: z.number().int().min(0).max(500).nullable(),
        is_warmup: z.boolean().optional(),
      }),
    )
    .max(80)
    .default([]),
});

const names = z.array(z.string().trim().min(1).max(100)).max(20);
const int = z.number().int().min(0).max(100).nullable();

export const exercisePatch = z
  .object({
    session_type: z.enum(SESSION_KINDS),
    position: z.number().int().min(0).max(100),
    name: z.string().trim().min(1, "Name is empty").max(100),
    aliases: names,
    sets: int,
    rep_min: int,
    rep_max: int,
    rep_note: text,
    substitutions: names,
    notes: text,
    step: z.number().finite().min(0).max(100).nullable(),
    step_unit: z.enum(["lb", "kg"]).nullable(),
    step_text: text,
    assisted: z.boolean(),
    active: z.boolean(),
  })
  .partial()
  .strict()
  .refine((e) => e.rep_min == null || e.rep_max == null || e.rep_min <= e.rep_max, "Rep range: low is above high");

export const exerciseCreate = z
  .object({ session_type: z.enum(SESSION_KINDS), name: z.string().trim().min(1, "Name is empty").max(100) })
  .passthrough();
