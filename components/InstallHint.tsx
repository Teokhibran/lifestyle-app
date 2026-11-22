"use client";

import { useEffect, useState } from "react";

const KEY = "install-hint-dismissed";

// Shown in iPhone Safari (not the home-screen app) until dismissed.
export function InstallHint() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // Reading browser-only state after mount is the point of this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setShow(ios && !standalone && localStorage.getItem(KEY) !== "1");
  }, []);

  if (!show) return null;

  return (
    <div className="mx-4 mt-4 flex items-start gap-3 rounded-xl bg-surface p-3 text-sm">
      <p className="flex-1">
        Install: tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        className="-m-2 min-h-11 min-w-11 text-muted"
        onClick={() => {
          localStorage.setItem(KEY, "1");
          setShow(false);
        }}
      >
        ✕
      </button>
    </div>
  );
}
