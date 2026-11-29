"use client";

import { motion } from "framer-motion";

export type Ring = { label: string; share: number; color: string; over?: boolean };

const SPRING = { type: "spring", stiffness: 180, damping: 20 } as const;

// Three concentric rings like a fitness watch (docs/06). Outer to inner. `over` paints the ring red
// (kcal past the top of the range).
export function Rings({ rings, size = 160, label }: { rings: Ring[]; size?: number; label: string }) {
  const stroke = size * 0.075;
  const gap = stroke * 0.35;
  const c = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="shrink-0">
      <g transform={`rotate(-90 ${c} ${c})`} fill="none" strokeLinecap="round">
        {rings.map((r, i) => {
          const radius = c - stroke / 2 - i * (stroke + gap);
          const len = 2 * Math.PI * radius;
          const color = r.over ? "var(--danger)" : r.color;
          return (
            <g key={r.label}>
              <circle cx={c} cy={c} r={radius} strokeWidth={stroke} style={{ stroke: `color-mix(in srgb, ${r.color} 22%, transparent)` }} />
              {r.share > 0 && (
                <motion.circle
                  cx={c}
                  cy={c}
                  r={radius}
                  strokeWidth={stroke}
                  style={{ stroke: color }}
                  strokeDasharray={len}
                  initial={{ strokeDashoffset: len }}
                  animate={{ strokeDashoffset: len * (1 - Math.min(1, r.share)) }}
                  transition={SPRING}
                />
              )}
            </g>
          );
        })}
      </g>
    </svg>
  );
}
