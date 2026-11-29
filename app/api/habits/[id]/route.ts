import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const patch = z.object({ name: z.string().trim().min(1).max(60).optional(), xp: z.number().int().min(0).max(200).optional(), active: z.boolean().optional(), target_number: z.number().positive().nullable().optional() }).strict();

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/habits/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const p = patch.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const { error } = await supabase.from("habits").update(p.data).eq("id", id);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});
