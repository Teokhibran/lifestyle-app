"use client";

import { useEffect, useState } from "react";
import { addMonths, monthGrid, monthLabel, monthOf } from "@/lib/dates";

const HEAD = ["S", "M", "T", "W", "T", "F", "S"];

// Month calendar in a bottom sheet. Dots mark days with logged rows. Tap a day to open it.
export function CalendarSheet({
  date,
  today,
  onPick,
  onClose,
}: {
  date: string;
  today: string;
  onPick: (d: string) => void;
  onClose: () => void;
}) {
  const [month, setMonth] = useState(monthOf(date));
  const [logged, setLogged] = useState<Record<string, Set<string>>>({});

  useEffect(() => {
    if (logged[month]) return;
    let live = true;
    fetch(`/api/days?month=${month}`)
      .then((r) => (r.ok ? r.json() : { dates: [] }))
      .then((j: { dates: string[] }) => live && setLogged((l) => ({ ...l, [month]: new Set(j.dates) })))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [month, logged]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const days = logged[month];

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" style={{ bottom: "calc(0px - var(--bottom-gap, 0px))" }} onClick={onClose}>
      <div
        role="dialog"
        aria-label="Pick a day"
        onClick={(e) => e.stopPropagation()}
        className="flex w-full max-w-[640px] flex-col gap-3 rounded-t-2xl bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, -1))}
            aria-label="Previous month"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-lg"
          >
            ‹
          </button>
          <h2 className="flex-1 text-center font-semibold">{monthLabel(month)}</h2>
          <button
            type="button"
            onClick={() => setMonth(addMonths(month, 1))}
            aria-label="Next month"
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-line text-lg"
          >
            ›
          </button>
        </div>

        <div className="grid grid-cols-7 text-center text-xs text-muted">
          {HEAD.map((h, i) => (
            <span key={i} className="py-1">
              {h}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {monthGrid(month).map((d, i) => {
            if (!d) return <span key={i} />;
            const selected = d === date;
            const isToday = d === today;
            return (
              <button
                key={d}
                type="button"
                onClick={() => onPick(d)}
                aria-label={d}
                aria-current={selected ? "date" : undefined}
                className={`flex min-h-12 flex-col items-center justify-center rounded-xl tabular-nums ${
                  selected
                    ? "bg-accent text-[var(--accent-fg)]"
                    : isToday
                      ? "border border-accent text-accent"
                      : "bg-surface"
                }`}
              >
                <span>{Number(d.slice(8))}</span>
                <span
                  className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                    days?.has(d) ? (selected ? "bg-[var(--accent-fg)]" : "bg-accent") : "bg-transparent"
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex gap-2">
          <button type="button" onClick={() => onPick(today)} className="btn-secondary flex-1">
            Today
          </button>
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
