import { cronAuthorized } from "@/lib/server/cron-auth";
import { adminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const KEEP_DAYS = 90;

// POST /api/cron/cleanup (daily, from the database scheduler): deletes photos older than 90 days from the
// private receipts bucket. The rows they produced stay; the Log shows that the photo is gone.
// ?dry=1 lists what would go. ?days=N and ?only=<path> exist for testing.
export async function POST(req: Request) {
  if (!cronAuthorized(req)) return Response.json({ error: "Not allowed" }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const dry = q.get("dry") === "1";
  const days = Math.max(0, Number(q.get("days") ?? KEEP_DAYS) || 0);
  const only = q.get("only");
  const cutoff = Date.now() - days * 86_400_000;
  const db = adminClient();
  const bucket = db.storage.from("receipts");

  // Photos are stored as {user_id}/{yyyy-mm}/{uuid}.jpg.
  const { data: users, error } = await bucket.list("", { limit: 1000 });
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const old: string[] = [];
  for (const u of users ?? []) {
    if (u.id) continue; // a file at the top level; folders have no id
    const { data: months } = await bucket.list(u.name, { limit: 1000 });
    for (const m of months ?? []) {
      if (m.id) continue;
      const { data: files } = await bucket.list(`${u.name}/${m.name}`, { limit: 1000 });
      for (const f of files ?? []) {
        const path = `${u.name}/${m.name}/${f.name}`;
        const made = Date.parse(f.created_at ?? "");
        if (!f.id || !Number.isFinite(made) || made >= cutoff) continue;
        if (only && path !== only) continue;
        old.push(path);
      }
    }
  }

  let removed = 0;
  if (!dry && old.length) {
    for (let i = 0; i < old.length; i += 100) {
      const { data, error: rmErr } = await bucket.remove(old.slice(i, i + 100));
      if (rmErr) return Response.json({ error: rmErr.message, removed }, { status: 500 });
      removed += data?.length ?? 0;
    }
  }
  // Error records are only for tracing recent problems.
  if (!dry) await db.from("app_errors").delete().lt("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString());
  return Response.json({ ok: true, dry, keep_days: days, found: old.length, removed });
}
