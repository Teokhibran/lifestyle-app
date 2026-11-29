import { z } from "zod";
import { DEFAULT_XP, xpTable } from "@/lib/game/xp";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET/PATCH /api/game/config → this person's XP values (Settings → Game).
export const GET = handle(async () => {
  const { userId } = await requireSession();
  const { data } = await adminClient().from("game_config").select("xp_table").eq("user_id", userId).maybeSingle();
  return Response.json({ xp_table: xpTable(data?.xp_table as Record<string, number> | null) });
});

const body = z.object({ xp_table: z.record(z.enum(Object.keys(DEFAULT_XP) as [string, ...string[]]), z.number().int().min(0).max(1000)) }).strict();

export const PATCH = handle(async (req: Request) => {
  const { userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "XP values are whole numbers from 0 to 1000");
  const { error } = await adminClient().from("game_config").upsert({ user_id: userId, xp_table: p.data.xp_table }, { onConflict: "user_id" });
  if (error) throw new HttpError(400, error.message);
  return Response.json({ xp_table: xpTable(p.data.xp_table) });
});
