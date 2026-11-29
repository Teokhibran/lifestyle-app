"use client";

import { AlertTriangle, Check } from "lucide-react";
import { useState } from "react";
import { XpLine, type GameLine } from "../game/XpLine";
import { flagsFor, type PersonRules } from "@/lib/recipes/rules";
import type { RecipeDraft } from "@/lib/recipes/types";
import { money } from "@/lib/format";

const r0 = (v: unknown) => (typeof v === "number" ? Math.round(v) : "–");

// Import preview (docs/11): what was read, every change, the swaps for *you*, then Save (+15 XP).
export function DraftPreview({ draft, rules, label, onSaved }: { draft: RecipeDraft; rules: PersonRules; label?: string; onSaved: (id: string) => void }) {
  const [title, setTitle] = useState(draft.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [game, setGame] = useState<GameLine | null>(null);
  const flags = flagsFor(draft.ingredients, rules);
  const ps = draft.per_serving;

  async function save() {
    setBusy(true);
    setError(null);
    const { stated, ...rest } = draft;
    void stated;
    const res = await fetch("/api/recipes", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...rest, title }) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(j?.error ?? "Couldn't save.");
    setGame(j.game);
    window.setTimeout(() => onSaved(j.id), 900);
  }

  return (
    <div className="card flex flex-col gap-3 p-4">
      {label && <span className="text-[13px] text-muted">{label}</span>}
      <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Recipe title" className="field text-lg font-black" />
      <div className="flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-kcal-tint px-3 py-1 text-kcal-ink">{draft.numbers_pending ? "kcal pending" : `${r0(ps.kcal)} kcal`}</span>
        <span className="rounded-full bg-protein-tint px-3 py-1 text-protein-ink">{draft.numbers_pending ? "protein pending" : `${r0(ps.protein_g)} g protein`}</span>
        {typeof ps.cost === "number" && <span className="rounded-full bg-gold-tint px-3 py-1 text-gold-ink">{money(ps.cost, ps.currency ?? "USD")}</span>}
        <span className="rounded-full bg-surface-2 px-3 py-1">per serving · makes {draft.servings}</span>
      </div>
      {flags.length > 0 && (
        <div className="flex flex-col gap-1 rounded-2xl bg-kcal-tint p-3 text-sm">
          <span className="flex items-center gap-1.5 font-black text-kcal-ink">
            <AlertTriangle className="h-4 w-4" aria-hidden /> Your rules
          </span>
          {flags.map((f) => (
            <span key={f.ingredient}>
              {f.ingredient} → {f.swap}
            </span>
          ))}
          <span className="text-xs text-muted">Swaps apply when you plan or cook it; the shared recipe stays as written.</span>
        </div>
      )}
      {draft.changes.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm">
          {draft.changes.map((c) => (
            <li key={c} className="flex gap-1.5">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-protein-ink" aria-hidden />
              {c}
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm text-link">
          {draft.ingredients.length} ingredients · {draft.steps.length} steps
        </summary>
        <ul className="flex flex-col gap-1 pb-2 text-sm">
          {draft.ingredients.map((i, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span>{i.name}</span>
              <span className="text-muted">{i.grams != null ? `${i.approx ? "~" : ""}${Math.round(i.grams)} g` : i.qty_text}</span>
            </li>
          ))}
        </ul>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-sm">
          {draft.steps.map((s) => (
            <li key={s.n}>{s.text}</li>
          ))}
        </ol>
      </details>
      {draft.source_url && (
        <a href={draft.source_url} target="_blank" rel="noreferrer" className="truncate text-sm text-link">
          Source: {draft.source_url}
        </a>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      {game ? <XpLine game={game} /> : (
        <button type="button" disabled={busy} onClick={save} className="btn-primary">
          {busy ? "Saving…" : "Save to cookbook"}
        </button>
      )}
    </div>
  );
}
