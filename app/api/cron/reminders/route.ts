import { timingSafeEqual } from "node:crypto";
import { isAllowedEmail } from "@/lib/auth";
import { addDays, weekStart } from "@/lib/dates";
import { dueReminders, localNow, type Reminders } from "@/lib/reminders";
import { sendPush, type Subscription } from "@/lib/server/push";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (!secret || got.length !== secret.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(secret));
}

// POST /api/cron/reminders (called every 15 minutes by the database scheduler, with the secret).
// For each person: work out what's due in their own timezone, send it to their phones, log it once a day.
// ?dry=1 reports what would be sent without sending or logging.
export async function POST(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const db = adminClient();

  const [{ data: settings, error }, { data: users }] = await Promise.all([
    db.from("settings").select("user_id, timezone, cook_days, reminders"),
    db.auth.admin.listUsers({ perPage: 100 }),
  ]);
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const allowed = new Set((users?.users ?? []).filter((u) => isAllowedEmail(u.email)).map((u) => u.id));

  const report: Array<{ user: string; local: string; due: string[]; sent: number }> = [];
  for (const s of settings ?? []) {
    if (!allowed.has(s.user_id)) continue;
    const now = localNow(s.timezone);
    const [subs, log, weight, plan] = await Promise.all([
      db.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", s.user_id),
      db.from("reminder_log").select("kind").eq("user_id", s.user_id).eq("local_date", now.date),
      db.from("entries").select("id").eq("user_id", s.user_id).eq("meal", "weight").eq("date", now.date).limit(1),
      db.from("plans").select("cooking").eq("user_id", s.user_id).eq("week_start", weekStart(now.date)).maybeSingle(),
    ]);
    const recipes = ((plan.data?.cooking ?? []) as Array<{ name: string; cook_day?: string }>)
      .filter((r) => !r.cook_day || r.cook_day === now.weekday)
      .map((r) => r.name);
    const due = dueReminders({
      reminders: s.reminders as Reminders,
      cookDays: s.cook_days ?? [],
      now,
      sentToday: new Set((log.data ?? []).map((l) => l.kind)),
      weighedToday: (weight.data ?? []).length > 0,
      recipes,
    });
    let sent = 0;
    if (!dry && subs.data?.length) {
      for (const d of due) {
        // Claim it first: if two runs overlap, only one gets the row and sends.
        const claim = await db
          .from("reminder_log")
          .upsert({ user_id: s.user_id, kind: d.kind, local_date: now.date }, { onConflict: "user_id,kind,local_date", ignoreDuplicates: true })
          .select("id");
        if (!claim.data?.length) continue;
        for (const sub of subs.data as Subscription[]) {
          const r = await sendPush(sub, { title: d.title, body: d.body, url: d.url, tag: d.kind });
          if (r === "sent") sent++;
          if (r === "gone") await db.from("push_subscriptions").delete().eq("id", sub.id);
        }
      }
    }
    report.push({ user: s.user_id.slice(0, 8), local: `${now.weekday} ${now.date} ${now.time}`, due: due.map((d) => d.kind), sent });
  }
  // Old log rows aren't needed after a few days.
  if (!dry) await db.from("reminder_log").delete().lt("local_date", addDays(localNow("UTC").date, -14));
  return Response.json({ ok: true, dry, report });
}
