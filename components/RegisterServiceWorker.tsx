"use client";

import { useEffect } from "react";

const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
const CHECK_EVERY_MS = 10 * 60 * 1000;

/** True while the user is typing or has unsent text, so a reload never throws away their words. */
function busyTyping(): boolean {
  const el = document.activeElement;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return true;
  return [...document.querySelectorAll("textarea")].some((t) => t.value.trim() !== "");
}

// Registers the service worker, and reloads the app when a newer deploy is live.
// A Home Screen app on iPhone resumes without reloading, so it could otherwise keep an old version for days.
export function RegisterServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    }
    if (BUILD === "dev") return;

    let last = 0;
    async function check() {
      if (document.visibilityState !== "visible" || Date.now() - last < 30_000) return;
      last = Date.now();
      const res = await fetch("/api/version", { cache: "no-store" }).catch(() => null);
      const j = await res?.json().catch(() => null);
      if (j?.build && j.build !== "dev" && j.build !== BUILD && !busyTyping()) window.location.reload();
    }
    document.addEventListener("visibilitychange", check);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
