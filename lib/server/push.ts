// Sends Web Push notifications (server only). Keys: NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY.
import "server-only";
import { sendNotification, setVapidDetails } from "web-push";

export type Subscription = { id: string; endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url: string; tag?: string };

let ready = false;
function setup() {
  if (ready) return;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) throw new Error("Push keys are not set");
  // The subject tells push services who to contact; the app's address, not a personal email.
  const app = process.env.NEXT_PUBLIC_APP_URL ?? "";
  setVapidDetails(app.startsWith("https://") ? app : "https://lifestyle-app-gules.vercel.app", pub, priv);
  ready = true;
}

/** "sent", "gone" (the phone unsubscribed: delete it) or "failed". */
export async function sendPush(sub: Subscription, payload: PushPayload): Promise<"sent" | "gone" | "failed"> {
  setup();
  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 4 * 3600, urgency: "normal", topic: payload.tag },
    );
    return "sent";
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) return "gone";
    console.error("push failed", status, (e as Error).message);
    return "failed";
  }
}
