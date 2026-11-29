import { Check, type LucideIcon } from "lucide-react";

export type Tone = "kcal" | "protein" | "train" | "water" | "gold" | "accent";
const TONE: Record<Tone, { fill: string; ink: string; tint: string }> = {
  kcal: { fill: "var(--kcal)", ink: "var(--kcal-ink)", tint: "var(--kcal-tint)" },
  protein: { fill: "var(--protein)", ink: "var(--protein-ink)", tint: "var(--protein-tint)" },
  train: { fill: "var(--train)", ink: "var(--train-ink)", tint: "var(--train-tint)" },
  water: { fill: "var(--water)", ink: "var(--water-ink)", tint: "var(--water-tint)" },
  gold: { fill: "var(--gold)", ink: "var(--gold-ink)", tint: "var(--gold-tint)" },
  accent: { fill: "var(--accent)", ink: "var(--link)", tint: "var(--accent-tint)" },
};
export const tone = (t: Tone) => TONE[t];

// One daily quest: icon tile, title, XP, progress bar. Done = green card with a check tile.
export function QuestCard({
  title,
  detail,
  share,
  xp,
  Icon,
  t,
}: {
  title: string;
  detail?: string;
  share: number;
  xp: number;
  Icon: LucideIcon;
  t: Tone;
}) {
  const done = share >= 1;
  const c = TONE[t];
  return (
    <div className={`card flex items-center gap-3 p-3.5 ${done ? "card-done" : ""}`}>
      <div className="tile" style={{ background: done ? "var(--protein)" : c.tint }}>
        {done ? (
          <Check className="h-6 w-6 text-white" strokeWidth={3} aria-hidden />
        ) : (
          <Icon className="h-6 w-6" style={{ color: c.ink }} strokeWidth={2.5} aria-hidden />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className={done ? "text-muted" : ""}>{title}</span>
          <span className="num shrink-0" style={{ color: done ? "var(--protein-ink)" : "var(--link)" }}>
            +{xp}
          </span>
        </div>
        {!done && (
          <div className="h-2.5 overflow-hidden rounded-full bg-track">
            <div className="h-full rounded-full" style={{ width: `${Math.round(share * 100)}%`, background: c.fill }} />
          </div>
        )}
        {detail && <span className="text-xs text-muted">{detail}</span>}
      </div>
    </div>
  );
}
