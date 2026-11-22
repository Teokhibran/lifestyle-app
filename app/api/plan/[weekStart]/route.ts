import { z } from "zod";
import { isIsoDate, weekStart } from "@/lib/dates";
import { loadPlan } from "@/lib/server/planning";
import { HttpError, handle, requireSession } from "@/lib/server/session";

async function week(ctx: RouteContext<"/api/plan/[weekStart]">) {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  return weekStart(raw);
}

// GET /api/plan/:weekStart → the week's plan or null.
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/plan/[weekStart]">) => {
  const start = await week(ctx);
  const { supabase, userId } = await requireSession();
  return Response.json({ plan: await loadPlan(supabase, userId, start) });
});

const patch = z.object({ checked: z.array(z.boolean()).max(60) }).strict();

// PATCH /api/plan/:weekStart { checked: [bool per grocery item] } → tick grocery items.
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/plan/[weekStart]">) => {
  const start = await week(ctx);
  const { supabase, userId } = await requireSession();
  const parsed = patch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const plan = await loadPlan(supabase, userId, start);
  if (!plan) throw new HttpError(404, "No plan for that week");
  if (parsed.data.checked.length !== plan.groceries.length) throw new HttpError(409, "The list changed; reload");
  const groceries = plan.groceries.map((g, i) => ({ ...g, checked: parsed.data.checked[i] }));
  const { error } = await supabase.from("plans").update({ groceries }).eq("id", plan.id);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ groceries });
});
