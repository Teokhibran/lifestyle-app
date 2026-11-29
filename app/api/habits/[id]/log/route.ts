import { z } from "zod";
import { isIsoDate, todayIn } from "@/lib/dates";
import { afterWrite } from "@/lib/game/engine";
import { habitDone } from "@/lib/game/habits";
import { adminClient } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ date: z.string().refine(isIsoDate).optional(), value: z.number().min(0).max(100000).nullable().optional(), undo: z.boolean().optional() }).strict();

// POST /api/habits/:id/log { date?, value? } → marks the habit done (pays its XP once a day); { undo } removes it.
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/habits/[id]/log">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const p = body.safeParse((await req.json().catch(() => ({}))) ?? {});
  if (!p.success) throw new HttpError(400, "Bad body");
  const { data: h } = await supabase.from("habits").select("*").eq("id", id).maybeSingle();
  if (!h) throw new HttpError(404, "No such habit");
  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const date = p.data.date && p.data.date <= today ? p.data.date : today;
  const db = adminClient();
  if (p.data.undo) {
    await db.from("habit_logs").delete().eq("habit_id", id).eq("user_id", userId).eq("date", date);
    return Response.json({ ok: true });
  }
  await db.from("habit_logs").upsert({ habit_id: id, user_id: userId, date, value: p.data.value ?? null }, { onConflict: "habit_id,date" });
  const done = habitDone(h, p.data.value, true);
  const game = await afterWrite(userId, { extra: done ? [{ kind: "habit", refId: id, date, xp: h.xp, refTable: "habits", note: h.name }] : [] });
  return Response.json({ done, game });
});
