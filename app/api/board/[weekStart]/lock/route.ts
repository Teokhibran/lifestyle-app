import { isIsoDate, weekStart } from "@/lib/dates";
import { lockWeek } from "@/lib/plan/server";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// POST /api/board/:weekStart/lock → locks the board, finalises the household grocery list, +60 XP once.
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/board/[weekStart]/lock">) => {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  const { supabase, userId } = await requireSession();
  const r = await lockWeek(supabase, userId, weekStart(raw));
  return Response.json({ grocery: r.list, game: r.game });
});
