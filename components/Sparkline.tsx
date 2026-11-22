// Tiny trend line of best weight over time (server-rendered SVG). Two points or more.
export function Sparkline({ values, inverse = false }: { values: number[]; inverse?: boolean }) {
  if (values.length < 2) return <span className="inline-block h-5 w-16" aria-hidden />;
  const w = 64;
  const h = 20;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => {
    const x = (i / (values.length - 1)) * (w - 4) + 2;
    const norm = (v - min) / span;
    const y = 2 + (inverse ? norm : 1 - norm) * (h - 4); // assisted: down is up
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const [lx, ly] = pts[pts.length - 1].split(",");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden className="text-accent">
      <polyline points={pts.join(" ")} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx={lx} cy={ly} r="2" fill="currentColor" />
    </svg>
  );
}
