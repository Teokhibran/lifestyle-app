import type { Stats } from "@/lib/game/stats";

const KEYS: Array<keyof Stats> = ["str", "end", "nut", "dis", "chef", "gold"];
const COLOR: Record<keyof Stats, string> = { str: "var(--train-ink)", end: "var(--water-ink)", nut: "var(--protein-ink)", dis: "var(--link)", chef: "var(--kcal-ink)", gold: "var(--gold-ink)" };

// Six stats on a hexagon (0-100), server-rendered SVG.
export function StatHex({ stats, size = 240 }: { stats: Partial<Stats>; size?: number }) {
  const c = size / 2;
  const R = c - 30;
  const pt = (i: number, r: number) => {
    const a = (Math.PI / 3) * i - Math.PI / 2;
    return [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
  };
  const ring = (f: number) => KEYS.map((_, i) => pt(i, R * f).join(",")).join(" ");
  const shape = KEYS.map((k, i) => pt(i, (R * Math.max(4, stats[k] ?? 0)) / 100).join(",")).join(" ");
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={KEYS.map((k) => `${k.toUpperCase()} ${stats[k] ?? 0}`).join(", ")}>
      {[1, 0.66, 0.33].map((f) => (
        <polygon key={f} points={ring(f)} fill="none" stroke="var(--line)" strokeWidth={2} />
      ))}
      <polygon points={shape} fill="color-mix(in srgb, var(--accent) 25%, transparent)" stroke="var(--accent)" strokeWidth={3} strokeLinejoin="round" />
      {KEYS.map((k, i) => {
        const [x, y] = pt(i, R + 16);
        return (
          <text key={k} x={x} y={y} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={900} fill={COLOR[k]}>
            {k.toUpperCase()} {stats[k] ?? 0}
          </text>
        );
      })}
    </svg>
  );
}
