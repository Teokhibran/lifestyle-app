import { getDay } from "@/lib/server/data";
import { handle, requireSession } from "@/lib/server/session";

export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/days/[date]">) => {
  const { date } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const day = await getDay(supabase, userId, date);
  return Response.json({
    entries: day.entries,
    totals: day.totals,
    targets: day.settings,
    spend: day.spend,
    pantry: day.pantry,
    budget: day.budget,
    weight: day.weight,
  });
});
