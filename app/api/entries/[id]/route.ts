import { afterWrite } from "@/lib/game/engine";
import { entryPatch, normalizeSource } from "@/lib/entry-schema";
import { getDay } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/entries/[id]">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const parsed = entryPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { data: entry, error } = await supabase
    .from("entries")
    .update(normalizeSource(parsed.data))
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (!entry) throw new HttpError(404, "Not found");
  const [day, game] = await Promise.all([getDay(supabase, userId, entry.date), afterWrite(userId, { entryIds: [entry.id] })]);
  return Response.json({ entry, totals: day.totals, game });
});

export const DELETE = handle(async (_req: Request, ctx: RouteContext<"/api/entries/[id]">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase.from("entries").delete().eq("id", id).select("date").maybeSingle();
  if (error) throw new HttpError(400, error.message);
  if (!data) throw new HttpError(404, "Not found");
  const day = await getDay(supabase, userId, data.date);
  return Response.json({ totals: day.totals });
});
