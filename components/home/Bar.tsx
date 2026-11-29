"use client";

import { motion } from "framer-motion";

// A labelled progress bar (look B): 14px, fully rounded, spring fill.
export function Bar({ label, value, share, fill, ink, over }: { label: string; value: string; share: number; fill: string; ink: string; over?: boolean }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-2">
        <span>{label}</span>
        <span className="num" style={{ color: over ? "var(--danger)" : ink }}>
          {value}
        </span>
      </div>
      <div className="h-3.5 overflow-hidden rounded-full bg-track" role="progressbar" aria-label={label} aria-valuenow={Math.round(share * 100)} aria-valuemin={0} aria-valuemax={100}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: over ? "var(--danger)" : fill }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.min(100, share * 100)}%` }}
          transition={{ type: "spring", stiffness: 180, damping: 20 }}
        />
      </div>
    </div>
  );
}
