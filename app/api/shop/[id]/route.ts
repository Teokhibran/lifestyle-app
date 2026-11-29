import { HttpError, handle, requireSession } from "@/lib/server/session";

// DELETE → retire a reward (kept in history).
export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/shop/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const { error } = await supabase.from("shop_items").update({ active: false }).eq("id", id);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});
