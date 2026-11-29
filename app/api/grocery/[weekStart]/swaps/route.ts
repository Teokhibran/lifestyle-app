import { isIsoDate, weekStart } from "@/lib/dates";
import { cheaperSwap } from "@/lib/plan/fill";
import { loadBoard } from "@/lib/plan/server";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const n = (v: unknown) => (typeof v === "number" ? v : null);

// POST /api/grocery/:weekStart/swaps → cheaper recipe with similar protein for your costliest planned slots (code).
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/grocery/[weekStart]/swaps">) => {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  const { supabase, userId } = await requireSession();
  const b = await loadBoard(supabase, userId, weekStart(raw));
  const recipes = b.recipes.map((r) => ({ id: r.id, title: r.title, servings: r.servings, tags: r.tags, kcal: n(r.per_serving?.kcal), protein: n(r.per_serving?.protein_g), cost: n(r.per_serving?.cost), rating: r.rating }));
  const byId = new Map(recipes.map((r) => [r.id, r]));
  const swaps = b.slots
    .filter((s) => s.kind === "recipe" && s.recipe_id && !s.locked && !s.eaten_entry_id && !s.batch_id)
    .map((s) => ({ s, r: byId.get(s.recipe_id!)! }))
    .filter((x) => x.r?.cost != null)
    .sort((a, b) => b.r.cost! * b.s.servings - a.r.cost! * a.s.servings)
    .slice(0, 5)
    .flatMap(({ s, r }) => {
      const c = cheaperSwap(r, recipes, s.slot);
      return c ? [{ slot_id: s.id, date: s.date, slot: s.slot, from: r.title, to: c.title, to_id: c.id, saves: Math.round((r.cost! - c.cost!) * s.servings * 100) / 100 }] : [];
    });
  return Response.json({ swaps });
});
