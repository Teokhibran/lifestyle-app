"use client";

import { useEffect, useRef, useState } from "react";
import { niceTicks } from "@/lib/progress";

export type ChartPoint = {
  x: number;
  y: number;
  title: string;
  value: string;
  sub?: string;
};

type Props = {
  label: string; // accessible name, e.g. "Weekly average weight"
  points: ChartPoint[]; // the series, x ascending (day numbers)
  faint?: Array<{ x: number; y: number }>; // context dots (single weigh-ins)
  refLine?: { y: number; label: string }; // goal
  xTicks?: Array<{ x: number; text: string }>;
  endText?: string; // direct label at the last point
  height?: number;
};

const PAD = { top: 14, right: 52, bottom: 22, left: 34 };

// One series, thin line + dots, recessive grid. Tap or drag anywhere: the crosshair snaps to the nearest
// point and a readout shows its value. Arrow keys do the same when focused. Single series: no legend.
export function LineChart({
  label,
  points,
  faint = [],
  refLine,
  xTicks = [],
  endText,
  height = 180,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) =>
      setWidth(Math.max(240, Math.round(e.contentRect.width))),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (!points.length) return null;
  const ys = [
    ...points.map((p) => p.y),
    ...faint.map((p) => p.y),
    ...(refLine ? [refLine.y] : []),
  ];
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys), 4);
  const yMin = ticks[0];
  const yMax = ticks[ticks.length - 1];
  // Decimals follow the tick spacing, so labels never repeat (94, 94.5, 95 instead of 94, 95, 95).
  const stepSize = ticks.length > 1 ? ticks[1] - ticks[0] : 1;
  const decimals = Number.isInteger(Math.round(stepSize * 100) / 100) ? 0 : 1;
  const yFormat = (v: number) =>
    v.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  const xs = [...points.map((p) => p.x), ...faint.map((p) => p.x)];
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const w = width - PAD.left - PAD.right;
  const h = height - PAD.top - PAD.bottom;
  const sx = (x: number) =>
    PAD.left + (xMax === xMin ? w / 2 : ((x - xMin) / (xMax - xMin)) * w);
  const sy = (y: number) =>
    PAD.top + (yMax === yMin ? h / 2 : (1 - (y - yMin) / (yMax - yMin)) * h);
  const path = points
    .map(
      (p, i) => `${i ? "L" : "M"}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`,
    )
    .join(" ");
  const last = points[points.length - 1];
  const a = active == null ? null : points[active];

  function pick(clientX: number) {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const px = clientX - rect.left;
    let best = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(sx(points[i].x) - px) < Math.abs(sx(points[best].x) - px))
        best = i;
    setActive(best);
  }

  // The readout sits in its own row above the plot (never over the line): latest point, or the tapped one.
  const shown = a ?? last;

  return (
    <div
      ref={box}
      className="relative w-full select-none"
      style={{ touchAction: "pan-y" }}
    >
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-10 items-center gap-2 text-xs"
      >
        <span
          className="inline-block h-0.5 w-3 shrink-0 rounded"
          style={{ background: "var(--chart)" }}
        />
        <strong className="shrink-0 whitespace-nowrap text-sm">{shown.value}</strong>
        <span className="min-w-0 truncate text-muted">
          {a ? "" : "Latest · "}
          {shown.title}
          {shown.sub ? ` · ${shown.sub}` : ""}
        </span>
      </div>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={`${label}. ${points.length} points; latest ${last.title}: ${last.value}.`}
        tabIndex={0}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerMove={(e) =>
          (e.pointerType === "mouse" || e.buttons) && pick(e.clientX)
        }
        onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowLeft")
            setActive((i) => Math.max(0, (i ?? points.length) - 1));
          if (e.key === "ArrowRight")
            setActive((i) => Math.min(points.length - 1, (i ?? -1) + 1));
          if (e.key === "Escape") setActive(null);
        }}
        onBlur={() => setActive(null)}
        className="block outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-lg"
      >
        {/* grid + y ticks: hairline, solid, recessive */}
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={sy(t)}
              y2={sy(t)}
              stroke="var(--line)"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 6}
              y={sy(t)}
              dy="0.32em"
              textAnchor="end"
              fontSize={11}
              fill="var(--muted)"
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {yFormat(t)}
            </text>
          </g>
        ))}
        {xTicks.map((t) => (
          <text
            key={t.x}
            x={sx(t.x)}
            y={height - 6}
            textAnchor="middle"
            fontSize={11}
            fill="var(--muted)"
          >
            {t.text}
          </text>
        ))}

        {refLine && (
          <g>
            <line
              x1={PAD.left}
              x2={width - PAD.right}
              y1={sy(refLine.y)}
              y2={sy(refLine.y)}
              stroke="var(--muted)"
              strokeWidth={1}
            />
            <text
              x={width - PAD.right + 4}
              y={sy(refLine.y)}
              dy="0.32em"
              fontSize={11}
              fill="var(--muted)"
            >
              {refLine.label}
            </text>
          </g>
        )}

        {faint.map((p, i) => (
          <circle
            key={i}
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={2.5}
            fill="var(--chart)"
            opacity={0.35}
          />
        ))}

        {points.length > 1 && (
          <path
            d={path}
            fill="none"
            stroke="var(--chart)"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}

        {a && (
          <line
            x1={sx(a.x)}
            x2={sx(a.x)}
            y1={PAD.top}
            y2={PAD.top + h}
            stroke="var(--muted)"
            strokeWidth={1}
          />
        )}

        {points.map((p, i) => (
          <circle
            key={i}
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={active === i ? 6 : 4}
            fill="var(--chart)"
            stroke="var(--background)"
            strokeWidth={2}
          />
        ))}

        {/* direct label at the end of the line, in text ink; dropped if it would sit on the goal label */}
        {endText && (!refLine || Math.abs(sy(last.y) - sy(refLine.y)) > 14) && (
          <text
            x={sx(last.x) + 8}
            y={sy(last.y)}
            dy="0.32em"
            fontSize={12}
            fontWeight={600}
            fill="var(--foreground)"
          >
            {endText}
          </text>
        )}
      </svg>
    </div>
  );
}
