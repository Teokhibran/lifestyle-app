import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const habitIn = z.object({
  name: z.string().trim().min(1).max(60),
  icon: z.string().max(30).nullable().optional(),
  schedule: z.union([z.object({ type: z.literal("daily") }), z.object({ type: z.literal("days"), days: z.array(z.enum(["sun", "mon", "tue", "wed", "thu", "fri", "sat"])).min(1) }), z.object({ type: z.literal("weekly"), times: z.number().int().min(1).max(7) })]),
  xp: z.number().int().min(0).max(200),
  stat_key: z.enum(["str", "end", "nut", "dis", "chef", "gold"]).nullable().optional(),
  check_type: z.enum(["tap", "number"]),
  target_number: z.number().positive().nullable().optional(),
  active: z.boolean().optional(),
});

export const GET = handle(async () => {
  const { supabase } = await requireSession();
  const { data } = await supabase.from("habits").select("*").order("created_at");
  return Response.json({ habits: data ?? [] });
});

export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const p = habitIn.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, p.error.issues[0]?.message ?? "Bad habit");
  const { data, error } = await supabase.from("habits").insert({ ...p.data, user_id: userId }).select("*").single();
  if (error) throw new HttpError(400, error.message);
  return Response.json({ habit: data });
});
