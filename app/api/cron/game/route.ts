import { isAllowedEmail } from "@/lib/auth";
import { localNow } from "@/lib/reminders";
import { catchUp, gameCtx } from "@/lib/game/engine";
import { cronAuthorized as authorized } from "@/lib/server/cron-auth";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// POST /api/cron/game — hourly from pg_cron (docs/10). Closes each person's previous day once their
// local time is 03:00-03:59 (Home also closes it on first open, whichever comes first). ?all=1 ignores the hour.
export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const all = new URL(req.url).searchParams.get("all") === "1";
  const db = adminClient();
  const [{ data: settings, error }, { data: users }] = await Promise.all([
    db.from("settings").select("user_id, timezone"),
    db.auth.admin.listUsers({ perPage: 100 }),
  ]);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const allowed = new Set((users?.users ?? []).filter((u) => isAllowedEmail(u.email)).map((u) => u.id));
  const report: Array<{ user: string; closed: number }> = [];
  for (const s of settings ?? []) {
    if (!allowed.has(s.user_id)) continue;
    const hour = Number(localNow(s.timezone).time.slice(0, 2));
    if (!all && hour !== 3) continue;
    try {
      report.push({ user: s.user_id.slice(0, 8), closed: await catchUp(s.user_id, await gameCtx(s.user_id, db)) });
    } catch (e) {
      console.error("cron game", e);
      report.push({ user: s.user_id.slice(0, 8), closed: -1 });
    }
  }
  return Response.json({ report });
}
