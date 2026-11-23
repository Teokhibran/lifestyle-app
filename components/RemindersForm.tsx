"use client";

import { useEffect, useState } from "react";
import type { Reminders } from "@/lib/reminders";

const DAYS = [
  ["sun", "Sunday"],
  ["mon", "Monday"],
  ["tue", "Tuesday"],
  ["wed", "Wednesday"],
  ["thu", "Thursday"],
  ["fri", "Friday"],
  ["sat", "Saturday"],
] as const;

type PhoneState = "checking" | "unsupported" | "not-installed" | "blocked" | "off" | "on";

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function currentSub(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

// Settings → Reminders: allow notifications on this phone, then choose which reminders and when.
export function RemindersForm({ initial, cookDays }: { initial: Reminders; cookDays: string[] }) {
  const [phone, setPhone] = useState<PhoneState>("checking");
  const [r, setR] = useState<Reminders>(initial);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // iPhone only offers push to apps opened from the Home Screen.
        return setPhone(/iPhone|iPad/.test(navigator.userAgent) && !standalone ? "not-installed" : "unsupported");
      }
      if (Notification.permission === "denied") return setPhone("blocked");
      setPhone((await currentSub()) ? "on" : "off");
    })().catch(() => setPhone("unsupported"));
  }, []);

  async function turnOn() {
    setBusy(true);
    setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") {
        setPhone(perm === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!key) throw new Error("Reminders aren't set up on the server yet.");
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
      const res = await fetch("/api/push/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "Couldn't save this phone.");
      setPhone("on");
      setMsg({ ok: true, text: "Notifications are on for this phone." });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Couldn't turn on notifications." });
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    const sub = await currentSub().catch(() => null);
    if (sub) {
      await fetch("/api/push/subscribe", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => null);
      await sub.unsubscribe().catch(() => null);
    }
    setBusy(false);
    setPhone("off");
    setMsg({ ok: true, text: "No more reminders on this phone." });
  }

  async function test() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    setMsg(res?.ok && j?.sent ? { ok: true, text: "Sent. It should arrive in a few seconds." } : { ok: false, text: j?.error ?? "Couldn't send the test." });
  }

  async function save(next: Reminders) {
    setR(next);
    setMsg(null);
    const res = await fetch("/api/settings", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reminders: next }) }).catch(() => null);
    if (!res?.ok) setMsg({ ok: false, text: (await res?.json().catch(() => null))?.error ?? "Couldn't save." });
  }

  const row = (title: string, sub: string, on: boolean, toggle: () => void, controls: React.ReactNode) => (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-4">
      <label className="flex min-h-11 items-center gap-3">
        <input type="checkbox" checked={on} onChange={toggle} className="h-5 w-5 accent-[var(--accent)]" />
        <span className="flex-1">
          <span className="block font-medium">{title}</span>
          <span className="block text-sm text-muted">{sub}</span>
        </span>
      </label>
      {on && <div className="flex gap-2">{controls}</div>}
    </div>
  );
  const time = (value: string, set: (v: string) => void, label: string) => (
    <input type="time" value={value} onChange={(e) => e.target.value && set(e.target.value)} aria-label={label} className="field flex-1" />
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl bg-surface p-4">
        <span className="font-medium">This phone</span>
        {phone === "checking" && <span className="text-sm text-muted">Checking…</span>}
        {phone === "not-installed" && (
          <span className="text-sm">
            iPhone only sends reminders to apps on the Home Screen. In Safari tap Share → <strong>Add to Home Screen</strong>, then open Lifestyle from
            the icon and come back here.
          </span>
        )}
        {phone === "unsupported" && <span className="text-sm text-muted">This browser can&apos;t receive reminders.</span>}
        {phone === "blocked" && (
          <span className="text-sm">
            Notifications are blocked for Lifestyle. Turn them on in the iPhone <strong>Settings → Notifications → Lifestyle</strong>, then come back.
          </span>
        )}
        {phone === "off" && (
          <button type="button" onClick={turnOn} disabled={busy} className="btn-primary">
            {busy ? "…" : "Turn on notifications"}
          </button>
        )}
        {phone === "on" && (
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={test} disabled={busy} className="btn-secondary">
              Send a test
            </button>
            <button type="button" onClick={turnOff} disabled={busy} className="btn-secondary">
              Turn off here
            </button>
          </div>
        )}
      </div>

      {row(
        "Log today's food",
        "Every evening, with today's totals so far. Skipped once dinner is logged.",
        r.food_log.on,
        () => save({ ...r, food_log: { ...r.food_log, on: !r.food_log.on } }),
        time(r.food_log.time, (v) => save({ ...r, food_log: { ...r.food_log, time: v } }), "Food reminder time"),
      )}
      {row(
        "Weekly weigh-in",
        "Once a week, after the bathroom and before eating. Skipped if you already weighed in that day.",
        r.weigh_in.on,
        () => save({ ...r, weigh_in: { ...r.weigh_in, on: !r.weigh_in.on } }),
        <>
          <select
            value={r.weigh_in.day}
            onChange={(e) => save({ ...r, weigh_in: { ...r.weigh_in, day: e.target.value as Reminders["weigh_in"]["day"] } })}
            aria-label="Weigh-in day"
            className="field flex-1"
          >
            {DAYS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          {time(r.weigh_in.time, (v) => save({ ...r, weigh_in: { ...r.weigh_in, time: v } }), "Weigh-in time")}
        </>,
      )}
      {row(
        "Plan the week",
        "Wrap the week and Start week.",
        r.start_week.on,
        () => save({ ...r, start_week: { ...r.start_week, on: !r.start_week.on } }),
        <>
          <select
            value={r.start_week.day}
            onChange={(e) => save({ ...r, start_week: { ...r.start_week, day: e.target.value as Reminders["start_week"]["day"] } })}
            aria-label="Planning day"
            className="field flex-1"
          >
            {DAYS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          {time(r.start_week.time, (v) => save({ ...r, start_week: { ...r.start_week, time: v } }), "Planning time")}
        </>,
      )}
      {row(
        "Cook day",
        `On ${cookDays.length ? cookDays.join(", ") : "your cook days"} (change them in Schedule), with the week's recipes.`,
        r.cook.on,
        () => save({ ...r, cook: { ...r.cook, on: !r.cook.on } }),
        time(r.cook.time, (v) => save({ ...r, cook: { ...r.cook, time: v } }), "Cook reminder time"),
      )}
      {msg && <p className={`text-sm ${msg.ok ? "text-accent" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
      <p className="text-xs text-muted">Times are in your time zone. Each reminder comes at most once a day; a late one is skipped after 3 hours.</p>
    </div>
  );
}
