// Match a logged exercise name ("shoulder press machine", "Bench Press (Barbell)") to the program.
export type MatchableExercise = {
  id: string;
  name: string;
  session_type: string;
  aliases: string[];
  substitutions: string[];
  active?: boolean;
};

export type Match<T> = { exercise: T; via: "name" | "alias" | "substitution" | "fuzzy" };

const SYNONYMS: Array<[RegExp, string]> = [
  [/\bdb\b/g, "dumbbell"],
  [/\bbb\b/g, "barbell"],
  [/\bohp\b/g, "overhead press"],
  [/\brdl\b/g, "romanian deadlift"],
  [/\bez\b/g, "ezbar"],
  [/\bez bar\b/g, "ezbar"],
  [/\btricep\b/g, "triceps"],
  [/\bbicep\b/g, "biceps"],
  [/\bpullup\b/g, "pull up"],
  [/\bpulldown\b/g, "pull down"],
];

/** Lowercase, no punctuation, simple plural -> singular, common short forms spelled out. */
export function normName(s: string): string {
  let t = s.toLowerCase().replace(/[()]/g, " ").replace(/[^a-z0-9]+/g, " ").trim();
  for (const [re, to] of SYNONYMS) t = t.replace(re, to);
  return t
    .split(/\s+/)
    .filter(Boolean)
    .map((w) =>
      w.endsWith("sses") || w.endsWith("ches") || w.endsWith("shes")
        ? w.slice(0, -2)
        : w.length > 3 && w.endsWith("s") && !w.endsWith("ss")
          ? w.slice(0, -1)
          : w,
    )
    .join(" ");
}

const STOP = new Set(["machine", "cable", "the", "a", "with", "on", "or", "and"]);

function tokens(s: string): Set<string> {
  return new Set(normName(s).split(" ").filter((w) => w && !STOP.has(w)));
}

function similarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const t of A) if (B.has(t)) both++;
  return both / (A.size + B.size - both);
}

/**
 * Best program exercise for a logged name, or null. Exact name > alias > substitution > fuzzy (token overlap).
 * `session` breaks ties in favour of today's session (e.g. lateral raise exists on push and upper).
 */
export function matchExercise<T extends MatchableExercise>(name: string, program: T[], session?: string | null): Match<T> | null {
  const n = normName(name);
  if (!n) return null;
  const pool = program.filter((e) => e.active !== false);
  const prefer = (list: T[]) => list.find((e) => e.session_type === session) ?? list[0];

  const byName = pool.filter((e) => normName(e.name) === n);
  if (byName.length) return { exercise: prefer(byName), via: "name" };
  const byAlias = pool.filter((e) => e.aliases.some((a) => normName(a) === n));
  if (byAlias.length) return { exercise: prefer(byAlias), via: "alias" };
  const bySub = pool.filter((e) => e.substitutions.some((a) => normName(a) === n));
  if (bySub.length) return { exercise: prefer(bySub), via: "substitution" };

  let best: { e: T; score: number } | null = null;
  for (const e of pool) {
    for (const cand of [e.name, ...e.aliases, ...e.substitutions]) {
      let score = similarity(name, cand);
      if (e.session_type === session) score += 0.05;
      if (!best || score > best.score) best = { e, score };
    }
  }
  return best && best.score >= 0.5 ? { exercise: best.e, via: "fuzzy" } : null;
}
