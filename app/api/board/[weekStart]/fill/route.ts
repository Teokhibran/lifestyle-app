import { z } from "zod";
import { isIsoDate, weekStart } from "@/lib/dates";
import { fillBoard } from "@/lib/plan/server";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ reshuffleSeed: z.number().int().optional() }).strict();

// POST /api/board/:weekStart/fill → Fill my week (code only); with reshuffleSeed, Reshuffle unlocked.
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/board/[weekStart]/fill">) => {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  const { supabase, userId } = await requireSession();
  const p = body.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!p.success) throw new HttpError(400, "Bad body");
  const added = await fillBoard(supabase, userId, weekStart(raw), { reshuffle: p.data.reshuffleSeed != null, seed: p.data.reshuffleSeed ?? 1 });
  return Response.json({ added });
});
