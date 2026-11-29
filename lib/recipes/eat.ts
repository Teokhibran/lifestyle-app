// "Log as eaten" / "Ate it" (docs/11): the recipe's per-serving numbers × servings as a home row, no Claude.
import "server-only";
import type { Session } from "@/lib/server/session";
import { nextSeq } from "@/lib/server/data";
import type { RecipeRow } from "./server";

const NUM = ["kcal", "protein_g", "carbs_g", "fat_g", "fiber_g", "sugar_g", "sat_fat_g", "sodium_mg"] as const;

export async function logRecipe(db: Session["supabase"], userId: string, r: Pick<RecipeRow, "title" | "per_serving" | "numbers_pending">, o: { date: string; meal: string; servings: number; currency: string }) {
  const ps = r.per_serving ?? {};
  const row: Record<string, unknown> = {
    user_id: userId,
    date: o.date,
    seq: await nextSeq(db, userId, o.date),
    meal: o.meal,
    item: r.title,
    qty: o.servings,
    unit: "serving",
    source: "home",
    currency: (typeof ps.currency === "string" ? ps.currency : o.currency).toUpperCase(),
    approx: true,
    notes: `${o.servings} x recipe serving${r.numbers_pending ? " (numbers pending)" : ""}`,
  };
  for (const k of NUM) row[k] = typeof ps[k] === "number" ? Math.round((ps[k] as number) * o.servings * 10) / 10 : null;
  row.cost = typeof ps.cost === "number" ? Math.round(ps.cost * o.servings * 100) / 100 : null;
  const { data, error } = await db.from("entries").insert(row).select("*").single();
  if (error) throw new Error(error.message);
  return data;
}
