"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Exercise } from "@/lib/server/training";

const KINDS = ["push", "pull", "legs", "upper", "lower", "cardio", "other"] as const;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

async function call(url: string, method: string, body?: unknown): Promise<string | null> {
  const res = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  if (res?.ok) return null;
  return (await res?.json().catch(() => null))?.error ?? "Couldn't save. Check your connection.";
}

// Settings → Program: sessions → exercises. Tap to edit; arrows reorder; inactive lifts stay greyed.
export function ProgramEditor({ exercises }: { exercises: Exercise[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Exercise | { session_type: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function move(list: Exercise[], i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= list.length || busy) return;
    setBusy(true);
    // Renumber the whole session so positions stay 1..n.
    const order = [...list];
    [order[i], order[j]] = [order[j], order[i]];
    await Promise.all(order.map((e, k) => (e.position === k + 1 ? null : call(`/api/exercises/${e.id}`, "PATCH", { position: k + 1 }))));
    setBusy(false);
    router.refresh();
  }

  return (
    <div className={`flex flex-col gap-4 ${busy ? "opacity-60" : ""}`}>
      {KINDS.map((kind) => {
        const list = exercises.filter((e) => e.session_type === kind).sort((a, b) => a.position - b.position);
        if (!list.length && (kind === "cardio" || kind === "other")) return null;
        return (
          <div key={kind} className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">{cap(kind)}</h2>
            <ul className="divide-y divide-line rounded-xl border border-line">
              {list.map((e, i) => (
                <li key={e.id} className={`flex items-center ${e.active ? "" : "opacity-50"}`}>
                  <button type="button" onClick={() => setEditing(e)} className="flex min-h-12 min-w-0 flex-1 flex-col px-3 py-2 text-left">
                    <span className="truncate">{e.name}</span>
                    <span className="truncate text-xs text-muted">
                      {e.sets ?? "?"} x {e.rep_min ?? "?"}-{e.rep_max ?? "?"}
                      {e.rep_note ? ` ${e.rep_note}` : ""}
                      {e.substitutions.length ? ` · or ${e.substitutions.join(", ")}` : ""}
                      {e.active ? "" : " · off"}
                    </span>
                  </button>
                  <button type="button" onClick={() => move(list, i, -1)} disabled={i === 0} aria-label={`Move ${e.name} up`} className="min-h-12 min-w-10 text-muted disabled:opacity-20">
                    ↑
                  </button>
                  <button type="button" onClick={() => move(list, i, 1)} disabled={i === list.length - 1} aria-label={`Move ${e.name} down`} className="min-h-12 min-w-10 text-muted disabled:opacity-20">
                    ↓
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={() => setEditing({ session_type: kind })} className="min-h-12 w-full px-3 text-left text-accent">
                  + Add exercise
                </button>
              </li>
            </ul>
          </div>
        );
      })}
      {editing && (
        <ExerciseSheet
          exercise={"id" in editing ? editing : null}
          sessionType={editing.session_type}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function ExerciseSheet({
  exercise,
  sessionType,
  onClose,
  onSaved,
}: {
  exercise: Exercise | null;
  sessionType: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const e = exercise;
  const [d, setD] = useState<Record<string, string | boolean>>({
    name: e?.name ?? "",
    session_type: e?.session_type ?? sessionType,
    sets: e?.sets?.toString() ?? "3",
    rep_min: e?.rep_min?.toString() ?? "8",
    rep_max: e?.rep_max?.toString() ?? "12",
    rep_note: e?.rep_note ?? "",
    substitutions: (e?.substitutions ?? []).join(", "),
    aliases: (e?.aliases ?? []).join(", "),
    step: e?.step?.toString() ?? "5",
    step_unit: e?.step_unit ?? "lb",
    step_text: e?.step_text ?? "",
    notes: e?.notes ?? "",
    assisted: e?.assisted ?? false,
    active: e?.active ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const set = (k: string, v: string | boolean) => setD((x) => ({ ...x, [k]: v }));
  const list = (s: string | boolean) =>
    String(s)
      .split(/[,;]/)
      .map((x) => x.trim())
      .filter(Boolean);

  async function save() {
    const n = (k: string) => {
      const t = String(d[k]).trim().replace(",", ".");
      return t === "" ? null : Number(t);
    };
    const body = {
      name: String(d.name).trim(),
      session_type: d.session_type,
      sets: n("sets"),
      rep_min: n("rep_min"),
      rep_max: n("rep_max"),
      rep_note: d.rep_note,
      substitutions: list(d.substitutions),
      aliases: list(d.aliases),
      step: n("step"),
      step_unit: d.step_unit,
      step_text: d.step_text,
      notes: d.notes,
      assisted: d.assisted,
      active: d.active,
    };
    if (!body.name) return setError("Name is empty.");
    for (const k of ["sets", "rep_min", "rep_max", "step"] as const)
      if (body[k] != null && !Number.isFinite(body[k])) return setError(`${k.replace("_", " ")} is not a number.`);
    for (const k of ["sets", "rep_min", "rep_max"] as const)
      if (body[k] != null && !Number.isInteger(body[k])) return setError(`${k.replace("_", " ")}: whole number.`);
    setBusy(true);
    setError(null);
    const err = await call(e ? `/api/exercises/${e.id}` : "/api/exercises", e ? "PATCH" : "POST", body);
    setBusy(false);
    if (err) return setError(err);
    onSaved();
  }

  async function remove() {
    if (!e) return;
    if (!confirm) return setConfirm(true);
    setBusy(true);
    const err = await call(`/api/exercises/${e.id}`, "DELETE");
    setBusy(false);
    if (err) return setError(err);
    onSaved();
  }

  const field = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label key={k} className="flex flex-col gap-1">
      <span className="text-xs text-muted">{label}</span>
      <input value={String(d[k])} onChange={(ev) => set(k, ev.target.value)} className="field w-full" {...props} />
    </label>
  );

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label={e ? "Edit exercise" : "New exercise"}
        onClick={(ev) => ev.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[640px] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{e ? "Edit exercise" : "New exercise"}</h2>
          <button type="button" onClick={onClose} className="min-h-11 min-w-11 text-muted" aria-label="Close">
            ✕
          </button>
        </div>
        {field("name", "Name")}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Session</span>
            <select value={String(d.session_type)} onChange={(ev) => set("session_type", ev.target.value)} className="field w-full">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          {field("rep_note", "Rep note", { placeholder: "each leg" })}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {field("sets", "Sets", { inputMode: "numeric" })}
          {field("rep_min", "Reps from", { inputMode: "numeric" })}
          {field("rep_max", "Reps to", { inputMode: "numeric" })}
        </div>
        {field("substitutions", "Substitutions (comma-separated)")}
        {field("aliases", "Other names, e.g. Hevy's (comma-separated)")}
        <div className="grid grid-cols-3 gap-2">
          {field("step", "Step", { inputMode: "decimal" })}
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Unit</span>
            <select value={String(d.step_unit)} onChange={(ev) => set("step_unit", ev.target.value)} className="field w-full">
              <option value="lb">lb</option>
              <option value="kg">kg</option>
            </select>
          </label>
          {field("step_text", "Step note", { placeholder: "next dumbbell" })}
        </div>
        {field("notes", "Notes")}
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={Boolean(d.assisted)} onChange={(ev) => set("assisted", ev.target.checked)} className="h-5 w-5" />
          <span>Assisted machine (weight = assist, less is better)</span>
        </label>
        <label className="flex min-h-11 items-center gap-3">
          <input type="checkbox" checked={Boolean(d.active)} onChange={(ev) => set("active", ev.target.checked)} className="h-5 w-5" />
          <span>In the program</span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex gap-2">
          {e && (
            <button type="button" onClick={remove} disabled={busy} className="btn-secondary flex-1 text-red-600 dark:text-red-400">
              {confirm ? "Tap again to delete" : "Delete"}
            </button>
          )}
          <button type="button" onClick={save} disabled={busy} className="btn-primary flex-1">
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
