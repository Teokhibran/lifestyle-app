import { z } from "zod";
import { isIsoDate } from "@/lib/dates";
import { adminClient } from "@/lib/supabase/admin";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// POST /api/game/seen { report?: date, level?: n } → marks the Day report / level-up as seen.
const body = z.object({ report: z.string().refine(isIsoDate).optional(), level: z.number().int().min(1).max(999).optional() }).strict();

export const POST = handle(async (req: Request) => {
  const { userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const db = adminClient();
  if (p.data.report) await db.from("day_reports").update({ seen_at: new Date().toISOString() }).eq("user_id", userId).eq("date", p.data.report);
  if (p.data.level) await db.from("game_state").update({ level_seen: p.data.level }).eq("user_id", userId).lte("level", 999);
  return Response.json({ ok: true });
});
