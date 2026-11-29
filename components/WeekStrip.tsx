import { Check, RotateCw, X } from "lucide-react";
import Link from "next/link";
import type { DayState, TrainDay } from "@/lib/server/training";

// Done ✓, skipped ✕, moved ↻ (docs/06); upcoming / missed as a dot.
function StateMark({ state }: { state: DayState }) {
  if (state === "done") return <Check className="h-3.5 w-3.5 text-protein-ink" strokeWidth={3} aria-hidden />;
  if (state === "skipped") return <X className="h-3.5 w-3.5 text-train-ink" strokeWidth={3} aria-hidden />;
  if (state === "moved") return <RotateCw className="h-3.5 w-3.5 text-gold-ink" strokeWidth={3} aria-hidden />;
  if (state === "missed") return <span className="h-2 w-2 rounded-full bg-train/40" aria-hidden />;
  if (state === "upcoming") return <span className="h-2 w-2 rounded-full border border-muted" aria-hidden />;
  return null;
}
export const STATE_LABEL: Record<DayState, string> = {
  done: "done",
  skipped: "skipped",
  moved: "moved",
  upcoming: "upcoming",
  missed: "not logged",
  rest: "rest",
};
const LETTER = ["S", "M", "T", "W", "T", "F", "S"];

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Sun-Sat: planned session per day and a mark for done / skipped / moved / upcoming; today glows.
export function WeekStrip({ days, today }: { days: TrainDay[]; today: string }) {
  return (
    <ol className="grid grid-cols-7 gap-1">
      {days.map((d, i) => {
        const type = d.workouts.find((w) => w.status === "done")?.session_type ?? d.planned;
        return (
          <li key={d.date}>
            <Link
              href={`/train/${d.date}`}
              aria-label={`${d.date}: ${type}, ${d.workouts.length ? d.workouts.map((w) => `${w.session_type} ${w.status}`).join(", ") : STATE_LABEL[d.state]}`}
              className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-[14px] border px-0.5 py-2 text-center ${
                d.date === today
                  ? "border-train bg-card-2 shadow-[inset_0_0_16px_color-mix(in_srgb,var(--train)_30%,transparent)]"
                  : "border-line bg-card"
              }`}
            >
              <span className="text-xs text-muted">{LETTER[i]}</span>
              <span className="num text-sm">{Number(d.date.slice(8))}</span>
              <span className={`w-full truncate text-[11px] ${type === "rest" ? "text-muted" : "font-medium"}`}>
                {type === "rest" ? "rest" : cap(type)}
              </span>
              {/* One dot per logged session (a day can hold a done and a skipped one); else the day's state. */}
              <span className="flex h-3.5 items-center gap-0.5">
                {(d.workouts.length ? d.workouts.map((w) => w.status as DayState) : [d.state]).slice(0, 3).map((st, k) => (
                  <StateMark key={k} state={st} />
                ))}
              </span>
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
