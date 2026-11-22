"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Markdown } from "./Markdown";
import { money } from "@/lib/format";
import type { ProposalDiff } from "@/lib/proposal-diff";

type Grocery = { item: string; amount?: string | null; est_price?: number | null; store?: string | null; checked: boolean };

// Tickable grocery list; ticks save right away (optimistic, rolled back on error).
export function GroceryChecklist({
  week,
  items,
  total,
  budget,
  currency,
}: {
  week: string;
  items: Grocery[];
  total: number | null;
  budget: number | null;
  currency: string;
}) {
  const [checked, setChecked] = useState(items.map((i) => i.checked));
  const [error, setError] = useState<string | null>(null);

  async function toggle(i: number) {
    const before = checked;
    const next = checked.map((c, j) => (j === i ? !c : c));
    setChecked(next);
    setError(null);
    const res = await fetch(`/api/plan/${week}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checked: next }),
    }).catch(() => null);
    if (!res?.ok) {
      setChecked(before);
      setError((await res?.json().catch(() => null))?.error ?? "Couldn't save the tick.");
    }
  }

  const left = items.reduce((sum, g, i) => (checked[i] || g.est_price == null ? sum : sum + g.est_price), 0);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Groceries</h2>
        <span className={`text-sm ${total != null && budget != null && total > budget ? "text-red-600 dark:text-red-400" : "text-muted"}`}>
          ~{money(total, currency)}
          {budget != null ? ` of ${money(budget, currency)}` : ""}
        </span>
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted">Nothing to buy.</p>
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {items.map((g, i) => (
            <li key={i}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 px-3 py-2">
                <input type="checkbox" checked={checked[i]} onChange={() => toggle(i)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
                <span className={`min-w-0 flex-1 ${checked[i] ? "text-muted line-through" : ""}`}>
                  <span className="block">{g.item}</span>
                  <span className="block text-xs text-muted">{[g.amount, g.store].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="text-sm tabular-nums">{money(g.est_price ?? null, currency)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {items.some((g, i) => !checked[i]) && checked.some(Boolean) && (
        <p className="text-xs text-muted">Still to buy: ~{money(Math.round(left * 100) / 100, currency)}</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

type Recipe = {
  name: string;
  portions?: number | null;
  kcal_per?: number | null;
  protein_per?: number | null;
  cook_day?: string | null;
  uses_leftovers?: string | null;
  ingredients?: string[];
  steps_md?: string | null;
};

// Recipe card; "Steps" asks Claude once for the full method and keeps it.
export function RecipeCard({ week, index, recipe }: { week: string; index: number; recipe: Recipe }) {
  const [steps, setSteps] = useState(recipe.steps_md ?? null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    if (steps) return setOpen((o) => !o);
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/plan/${week}/steps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(j?.error ?? "Couldn't get the steps.");
    setSteps(j.steps_md);
    setOpen(true);
  }

  return (
    <div className="flex flex-col gap-1 rounded-xl border border-line p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">{recipe.name}</span>
        {recipe.cook_day && <span className="shrink-0 text-xs uppercase text-muted">cook {recipe.cook_day}</span>}
      </div>
      <span className="text-sm text-muted">
        {[
          recipe.portions ? `${recipe.portions} portions` : null,
          recipe.kcal_per != null ? `${recipe.kcal_per} kcal` : null,
          recipe.protein_per != null ? `${recipe.protein_per} g protein each` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {recipe.uses_leftovers && <span className="text-sm">Uses: {recipe.uses_leftovers}</span>}
      {recipe.ingredients?.length ? <span className="text-xs text-muted">{recipe.ingredients.join(", ")}</span> : null}
      <button type="button" onClick={load} disabled={busy} className="mt-1 min-h-11 self-start text-sm text-accent">
        {busy ? "Getting steps…" : steps ? (open ? "Hide steps" : "Steps") : "Steps"}
      </button>
      {open && steps && (
        <div className="rounded-lg bg-surface px-3 py-2 text-sm">
          <Markdown>{steps}</Markdown>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</span>
      <div className="text-sm">{children}</div>
    </div>
  );
}

// Pending blueprint proposal: what changes, then Approve or Reject. Nothing changes before Approve.
export function ProposalCard({ id, summary, diff }: { id: string; summary: string; diff: ProposalDiff }) {
  const router = useRouter();
  const [busy, setBusy] = useState<null | "approve" | "reject">(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(what: "approve" | "reject") {
    setBusy(what);
    setError(null);
    const res = await fetch(`/api/blueprint/${what}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return setError((await res?.json().catch(() => null))?.error ?? "Couldn't save.");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 rounded-xl border-2 border-accent p-4">
      <h2 className="font-semibold">Blueprint proposal</h2>
      <div className="text-sm">
        <Markdown>{summary}</Markdown>
      </div>
      {diff.settings.length > 0 && (
        <Row label="Targets and settings">
          {diff.settings.map((s) => (
            <div key={s.key}>
              {s.key.replace(/_/g, " ")}: <span className="text-muted line-through">{s.from}</span> → <strong>{s.to}</strong>
            </div>
          ))}
        </Row>
      )}
      {(diff.added.length > 0 || diff.removed.length > 0 || diff.changed.length > 0) && (
        <Row label="Program">
          {diff.added.map((a) => (
            <div key={a}>+ {a}</div>
          ))}
          {diff.removed.map((r) => (
            <div key={r} className="text-muted">
              − {r} (kept in history, taken out of the program)
            </div>
          ))}
          {diff.changed.map((c) => (
            <div key={c.name}>
              {c.name}: <span className="text-muted line-through">{c.from}</span> → <strong>{c.to}</strong>
            </div>
          ))}
        </Row>
      )}
      {diff.sections.length > 0 && <Row label="Notes rewritten">{diff.sections.map((s) => s.replace(/_/g, " ")).join(", ")}</Row>}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => decide("reject")} disabled={!!busy} className="btn-secondary">
          {busy === "reject" ? "…" : "Reject"}
        </button>
        <button type="button" onClick={() => decide("approve")} disabled={!!busy} className="btn-primary">
          {busy === "approve" ? "Applying…" : "Approve"}
        </button>
      </div>
    </div>
  );
}
