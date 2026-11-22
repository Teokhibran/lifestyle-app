import { entryCreate, normalizeSource } from "@/lib/entry-schema";
import { getDay, nextSeq } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// Manual add (no Claude). Quick-add from saved foods comes in Phase 2.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const parsed = entryCreate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const row = normalizeSource(parsed.data);
  const seq = row.seq ?? (await nextSeq(supabase, userId, row.date));
  const { data: entry, error } = await supabase
    .from("entries")
    .insert({ ...row, seq, user_id: userId })
    .select("*")
    .single();
  if (error) throw new HttpError(400, error.message);
  const day = await getDay(supabase, userId, row.date);
  return Response.json({ entry, totals: day.totals });
});
