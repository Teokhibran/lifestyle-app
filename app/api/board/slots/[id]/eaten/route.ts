import { z } from "zod";
import { ateIt } from "@/lib/plan/server";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ servings: z.number().positive().max(10).optional() }).strict();

// POST /api/board/slots/:id/eaten → "Ate it" (no Claude). "Ate it, but…" goes to the Log instead.
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/board/slots/[id]/eaten">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const p = body.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!p.success) throw new HttpError(400, "Bad body");
  return Response.json(await ateIt(supabase, userId, id, p.data.servings));
});
