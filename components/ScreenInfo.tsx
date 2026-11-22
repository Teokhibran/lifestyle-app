"use client";

import { useEffect, useState } from "react";
import { bottomGap } from "./ScreenFit";

// Small readout at the bottom of Settings: app version and what the phone reports about its screen.
// Helps when something looks off on one phone but not another.
export function ScreenInfo() {
  const [info, setInfo] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const standalone = window.matchMedia("(display-mode: standalone)").matches;
      const sh = Math.max(window.screen.width, window.screen.height);
      setInfo(
        [
          `Version ${(process.env.NEXT_PUBLIC_BUILD_ID ?? "dev").slice(0, 7)}`,
          standalone ? "Home Screen app" : "browser",
          `screen ${sh}`,
          `view ${window.innerHeight}`,
          `gap fix ${bottomGap()}px`,
        ].join(" · "),
      );
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return info ? <p className="text-center text-xs text-muted">{info}</p> : null;
}
