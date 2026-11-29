import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { entryCreate, normalizeSource } from "@/lib/entry-schema";
import { entryFromFood } from "@/lib/food-schema";
import { getDay, nextSeq } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { afterWrite } from "@/lib/game/engine";

// Quick-add from a saved food: no Claude call.
const quickAdd = z
  .object({
    date: z.string().refine(isIsoDate, "Use YYYY-MM-DD"),
    food_slug: z.string().min(1),
    meal: z.enum(["breakfast", "lunch", "dinner", "snack"]),
    servings: z.number().positive().max(50),
  })
  .strict();

// POST /api/entries: a manual row, or { date, food_slug, meal, servings } for quick-add.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const raw = await req.json().catch(() => null);

  let row: Record<string, unknown> & { date: string };
  let foodUse: { id: string; times_used: number } | null = null;
  if (raw && typeof raw === "object" && "food_slug" in raw) {
    const q = quickAdd.safeParse(raw);
    if (!q.success) throw new HttpError(400, q.error.issues[0]?.message ?? "Bad body");
    const { data: food, error } = await supabase
      .from("foods")
      .select("*")
      .eq("user_id", userId)
      .eq("slug", q.data.food_slug)
      .maybeSingle();
    if (error) throw new HttpError(400, error.message);
    if (!food) throw new HttpError(404, "No saved food with that slug");
    row = { ...entryFromFood(food, q.data.servings), date: q.data.date, meal: q.data.meal };
    foodUse = food;
  } else {
    const parsed = entryCreate.safeParse(raw);
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
    row = normalizeSource(parsed.data);
  }

  const seq = (row.seq as number | undefined) ?? (await nextSeq(supabase, userId, row.date));
  const { data: entry, error } = await supabase
    .from("entries")
    .insert({ ...row, seq, user_id: userId })
    .select("*")
    .single();
  if (error) throw new HttpError(400, error.message);
  if (foodUse) await supabase.from("foods").update({ times_used: foodUse.times_used + 1 }).eq("id", foodUse.id);
  const [day, game] = await Promise.all([getDay(supabase, userId, row.date), afterWrite(userId, { entryIds: [entry.id] })]);
  return Response.json({ entry, totals: day.totals, game });
});
