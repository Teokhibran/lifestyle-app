// What a blueprint proposal would change, for the Approve screen.
import { normName } from "./exercise-match";

type Ex = { session_type: string; name: string; sets?: number | null; rep_min?: number | null; rep_max?: number | null; active?: boolean };

export type ProposalDiff = {
  settings: Array<{ key: string; from: string; to: string }>;
  added: string[];
  removed: string[];
  changed: Array<{ name: string; from: string; to: string }>;
  sections: string[];
};

const show = (v: unknown): string =>
  v == null ? "–" : Array.isArray(v) ? v.join(", ") || "–" : typeof v === "object" ? JSON.stringify(v) : String(v);
const scheme = (e: Ex) => `${e.sets ?? "?"} x ${e.rep_min ?? "?"}-${e.rep_max ?? "?"}`;

export function proposalDiff(
  current: { settings: Record<string, unknown>; program: Ex[]; sections: Array<{ key: string; body_md: string }> },
  p: { settings_patch: Record<string, unknown>; exercises: Ex[]; blueprint_sections: Array<{ key: string; body_md: string }> },
): ProposalDiff {
  const settings = Object.entries(p.settings_patch)
    .filter(([k, v]) => JSON.stringify(current.settings[k] ?? null) !== JSON.stringify(v ?? null))
    .map(([k, v]) => {
      if (k === "schedule" && v && typeof v === "object") {
        const cur = (current.settings.schedule ?? {}) as Record<string, string>;
        const days = Object.entries(v as Record<string, string>).filter(([d, t]) => cur[d] !== t);
        return { key: "schedule", from: days.map(([d]) => `${d} ${cur[d] ?? "–"}`).join(", "), to: days.map(([d, t]) => `${d} ${t}`).join(", ") };
      }
      return { key: k, from: show(current.settings[k]), to: show(v) };
    });

  const active = current.program.filter((e) => e.active !== false);
  const key = (e: Ex) => `${e.session_type}|${normName(e.name)}`;
  const now = new Map(active.map((e) => [key(e), e]));
  const next = new Map(p.exercises.map((e) => [key(e), e]));
  const label = (e: Ex) => `${e.session_type}: ${e.name}`;

  const added: string[] = [];
  const changed: ProposalDiff["changed"] = [];
  for (const [k, e] of next) {
    const old = now.get(k);
    if (!old) added.push(`${label(e)} ${scheme(e)}`);
    else if (scheme(old) !== scheme(e)) changed.push({ name: label(e), from: scheme(old), to: scheme(e) });
  }
  const removed = p.exercises.length ? [...now].filter(([k]) => !next.has(k)).map(([, e]) => label(e)) : [];

  const sections = p.blueprint_sections
    .filter((s) => (current.sections.find((c) => c.key === s.key)?.body_md ?? "").trim() !== s.body_md.trim())
    .map((s) => s.key);

  return { settings, added, removed, changed, sections };
}

export function isEmptyDiff(d: ProposalDiff): boolean {
  return !d.settings.length && !d.added.length && !d.removed.length && !d.changed.length && !d.sections.length;
}
