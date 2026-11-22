"use client";

import { useEffect } from "react";

/** How much shorter the app's viewport is than the screen, in px, when opened from the Home Screen. */
export function bottomGap(): number {
  const standalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!standalone) return 0;
  const landscape = window.matchMedia("(orientation: landscape)").matches;
  const screenH = landscape
    ? Math.min(window.screen.width, window.screen.height)
    : Math.max(window.screen.width, window.screen.height);
  const gap = Math.round(screenH - window.innerHeight);
  // Only a status-bar-sized gap is the iOS quirk; anything else (keyboard open, split view) is left alone.
  return gap > 0 && gap <= 80 ? gap : 0;
}

// iPhone Home Screen apps can get a viewport that stops short of the bottom of the screen, which leaves
// an empty strip under the tab bar. Measure it and let bottom-pinned bars move down by that much.
export function ScreenFit() {
  useEffect(() => {
    const apply = () => document.documentElement.style.setProperty("--bottom-gap", `${bottomGap()}px`);
    apply();
    window.addEventListener("resize", apply);
    window.addEventListener("orientationchange", apply);
    return () => {
      window.removeEventListener("resize", apply);
      window.removeEventListener("orientationchange", apply);
    };
  }, []);
  return null;
}
