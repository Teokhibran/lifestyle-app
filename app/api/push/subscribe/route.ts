import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const sub = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

// POST /api/push/subscribe (the phone's PushSubscription) → reminders can reach this phone.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const parsed = sub.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, "Bad subscription");
  const { endpoint, keys } = parsed.data;
  const { error } = await supabase.from("push_subscriptions").upsert(
    { user_id: userId, endpoint, p256dh: keys.p256dh, auth: keys.auth, user_agent: req.headers.get("user-agent")?.slice(0, 300) ?? null },
    { onConflict: "endpoint" },
  );
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});

// DELETE /api/push/subscribe { endpoint } → stop reminders on this phone.
export const DELETE = handle(async (req: Request) => {
  const { supabase } = await requireSession();
  const body = z.object({ endpoint: z.string().max(1000) }).safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, "Bad body");
  const { error } = await supabase.from("push_subscriptions").delete().eq("endpoint", body.data.endpoint);
  if (error) throw new HttpError(400, error.message);
  return Response.json({ ok: true });
});
