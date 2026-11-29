import { z } from "zod";
import { gearFor } from "@/lib/game/levels";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// PATCH /api/game/avatar { preset, color, gear[] } — gear only from what the level has unlocked.
const body = z.object({
  preset: z.number().int().min(0).max(5),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  gear: z.array(z.string().max(20)).max(6),
});

export const PATCH = handle(async (req: Request) => {
  const { userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad avatar");
  const db = adminClient();
  const { data: st } = await db.from("game_state").select("level, avatar").eq("user_id", userId).single();
  const loot = ((st?.avatar ?? {}) as { loot?: string[] }).loot ?? [];
  const allowed = new Set([...gearFor(st?.level ?? 1), ...loot]);
  const avatar = { ...p.data, gear: p.data.gear.filter((g) => allowed.has(g)), loot };
  const { error } = await db.from("game_state").update({ avatar }).eq("user_id", userId);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ avatar });
});
