"use client";

import { useEffect, useState } from "react";

/** Reads env(safe-area-inset-*) through a hidden probe element. */
function safeArea(): { top: number; bottom: number } {
  const probe = document.createElement("div");
  probe.style.cssText =
    "position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)";
  document.body.appendChild(probe);
  const cs = getComputedStyle(probe);
  const out = { top: Math.round(parseFloat(cs.paddingTop)), bottom: Math.round(parseFloat(cs.paddingBottom)) };
  probe.remove();
  return out;
}

// Small readout at the bottom of Settings: app version and what the phone reports about its screen.
// Helps when something looks off on one phone but not another.
export function ScreenInfo() {
  const [info, setInfo] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      const sa = safeArea();
      setInfo(
        [
          `Version ${(process.env.NEXT_PUBLIC_BUILD_ID ?? "dev").slice(0, 7)}`,
          standalone ? "Home Screen app" : "browser",
          `screen ${Math.max(window.screen.width, window.screen.height)}`,
          `view ${window.innerHeight}`,
          `safe ${sa.top}/${sa.bottom}`,
        ].join(" · "),
      );
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return info ? <p className="text-center text-xs text-muted">{info}</p> : null;
}
