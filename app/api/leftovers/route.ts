import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

export const GET = handle(async () => {
  const { supabase } = await requireSession();
  const { data } = await supabase.from("leftovers").select("*").gt("portions_left", 0).order("cooked_on");
  return Response.json({ leftovers: data ?? [] });
});

const body = z.object({ id: z.string().uuid(), portions_left: z.number().min(0).max(50) }).strict();
// PATCH { id, portions_left } → fix the count or clear it (0).
export const PATCH = handle(async (req: Request) => {
  const { supabase } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const { error } = await supabase.from("leftovers").update({ portions_left: p.data.portions_left }).eq("id", p.data.id);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});
