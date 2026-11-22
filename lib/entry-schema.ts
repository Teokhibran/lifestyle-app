// Zod schemas for manual entry edits (PATCH /api/entries/:id, POST /api/entries).
import { z } from "zod";
import { isIsoDate } from "./dates";
import { MEALS, NUTRIENT_KEYS, SOURCES } from "./entries";

const n = z.number().finite().nullable();
const text = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .nullable();

const nutrientShape = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, n])) as Record<
  (typeof NUTRIENT_KEYS)[number],
  typeof n
>;

export const entryPatch = z
  .object({
    date: z.string().refine(isIsoDate, "Use YYYY-MM-DD"),
    meal: z.enum(MEALS),
    item: z.string().trim().min(1, "Item is empty"),
    qty: n,
    unit: text,
    source: z.enum(SOURCES).nullable(),
    cost: n,
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .transform((s) => (s === "" ? null : s))
      .nullable(),
    notes: text,
    approx: z.boolean(),
    seq: z.number().int(),
    ...nutrientShape,
  })
  .partial()
  .strict();

export const entryCreate = entryPatch.required({ date: true, meal: true, item: true });

export type EntryPatch = z.infer<typeof entryPatch>;

/** Grocery rows always have source grocery; weight rows have none. */
export function normalizeSource<T extends { meal?: string; source?: string | null }>(p: T): T {
  if (p.meal === "grocery") return { ...p, source: "grocery" };
  if (p.meal === "weight") return { ...p, source: null };
  return p;
}
