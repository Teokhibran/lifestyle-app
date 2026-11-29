"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";

const KEY = "levelup-shown-on";

// Full-screen level-up burst (docs/10): new level and title. At most once a day; later level-ups wait.
export function LevelUp({ level, seen, title, today }: { level: number; seen: number; title: string; today: string }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (level <= seen || localStorage.getItem(KEY) === today) return;
    localStorage.setItem(KEY, today);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads browser-only state after mount
    setOpen(true);
    if (!reduce) import("canvas-confetti").then((m) => m.default({ particleCount: 140, spread: 80, origin: { y: 0.6 } }));
  }, [level, seen, today, reduce]);

  const close = () => {
    setOpen(false);
    fetch("/api/game/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ level }) }).catch(() => {});
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`Level ${level}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={close}
        >
          <motion.div
            className="card flex w-full max-w-sm flex-col items-center gap-3 p-6 text-center text-white"
            style={{ background: "var(--hero-bg)", borderColor: "var(--hero-edge)" }}
            initial={{ scale: 0.7 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 18 }}
          >
            <span className="text-sm text-[#EDE9FE]">Level up!</span>
            <span className="num rounded-2xl bg-[#FACC15] px-4 py-1 text-4xl text-[#422006]">LV {level}</span>
            <span className="text-lg font-black">{title}</span>
            <button type="button" className="btn-primary mt-2 w-full bg-[#FACC15] text-[#422006]" onClick={close}>
              Nice
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
