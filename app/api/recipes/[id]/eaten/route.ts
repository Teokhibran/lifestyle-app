import { z } from "zod";
import { isIsoDate, todayIn } from "@/lib/dates";
import { afterWrite } from "@/lib/game/engine";
import { logRecipe } from "@/lib/recipes/eat";
import { listRecipes } from "@/lib/recipes/server";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ servings: z.number().positive().max(10).default(1), meal: z.enum(["breakfast", "lunch", "dinner", "snack"]), date: z.string().refine(isIsoDate).optional() }).strict();

// POST /api/recipes/:id/eaten → logs it for this person (no Claude).
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/recipes/[id]/eaten">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const [r] = await listRecipes(supabase, userId, { id });
  if (!r) throw new HttpError(404, "No such recipe");
  const { settings } = await getSettings(supabase);
  const entry = await logRecipe(supabase, userId, r, { date: p.data.date ?? todayIn(settings.timezone), meal: p.data.meal, servings: p.data.servings, currency: settings.currency });
  const game = await afterWrite(userId, { entryIds: [entry.id] });
  return Response.json({ entry, game });
});
