import { Check } from "lucide-react";

// One daily quest with a progress bar. Phase 7 shows real progress; XP is paid from Phase 8.
export function QuestCard({
  title,
  detail,
  share,
  xp,
  color,
}: {
  title: string;
  detail: string;
  share: number;
  xp: number;
  color: string; // CSS colour, e.g. var(--protein)
}) {
  const done = share >= 1;
  return (
    <div className="card flex flex-col gap-2 p-3.5" style={done ? { borderColor: color } : undefined}>
      <div className="flex items-center justify-between gap-2">
        <span className={`flex items-center gap-2 ${done ? "text-muted line-through" : ""}`}>
          {done && <Check className="h-5 w-5 shrink-0" style={{ color }} strokeWidth={2.5} aria-hidden />}
          {title}
        </span>
        <span className="num shrink-0 font-semibold" style={{ color: done ? color : "var(--xp-2)" }}>
          +{xp} XP
        </span>
      </div>
      {!done && (
        <div className="h-2 overflow-hidden rounded-full bg-line">
          <div className="h-full rounded-full" style={{ width: `${Math.round(share * 100)}%`, background: color }} />
        </div>
      )}
      <span className="text-xs text-muted">{detail}</span>
    </div>
  );
}
