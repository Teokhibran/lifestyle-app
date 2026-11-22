import { sendPush, type Subscription } from "@/lib/server/push";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// POST /api/push/test → a test notification to each of the user's phones.
export const POST = handle(async () => {
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("user_id", userId);
  if (error) throw new HttpError(400, error.message);
  if (!data?.length) throw new HttpError(404, "Turn on notifications on this phone first.");
  const results = await Promise.all(
    (data as Subscription[]).map(async (s) => {
      const r = await sendPush(s, { title: "Lifestyle", body: "Reminders work on this phone.", url: "/settings/reminders", tag: "test" });
      if (r === "gone") await supabase.from("push_subscriptions").delete().eq("id", s.id);
      return r;
    }),
  );
  return Response.json({ sent: results.filter((r) => r === "sent").length, gone: results.filter((r) => r === "gone").length });
});
