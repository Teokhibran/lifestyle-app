"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Markdown } from "./Markdown";

const KINDS = ["push", "pull", "legs", "upper", "lower", "cardio", "other"] as const;
type Ex = { name: string; session_type: string };
type Row = { exercise_name: string; weight: string; reps: string };
type Per = { name: string; sets_done: string; next_target: string; flag: string };

const num = (s: string) => {
  const t = s.trim().replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

// Session page actions: log loosely (Claude), log by form, mark skipped.
export function SessionActions({
  date,
  sessionType,
  isFuture,
  exercises,
}: {
  date: string;
  sessionType: string | null;
  isFuture: boolean;
  exercises: Ex[];
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [reply, setReply] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [skip, setSkip] = useState(false);
  const [reason, setReason] = useState("");
  const [kind, setKind] = useState<string>(sessionType ?? "push");

  async function loose() {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setError(null);
    setReply(null);
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: t, date }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(j?.error ?? "Couldn't send. Check your connection.");
    setText("");
    setReply(j.message.content);
    router.refresh();
  }

  async function markSkipped() {
    setBusy(true);
    setError(null);
    const res = await fetch("/api/workouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, session_type: kind, status: "skipped", notes: reason, sets: [] }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError((await res?.json().catch(() => null))?.error ?? "Couldn't save.");
    setSkip(false);
    setReason("");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 pb-4">
      <h2 className="text-sm font-semibold uppercase tracking-wide text-muted">Log</h2>
      <div className="flex items-end gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder={'Log loosely… "bench 94x8,8,8; lat pulldown 90x10,10,9"'}
          aria-label="Log loosely"
          className="field min-w-0 flex-1 resize-none py-3 leading-6"
        />
        <button type="button" onClick={loose} disabled={busy || !text.trim()} className="btn-primary min-w-16">
          {busy ? "…" : "Send"}
        </button>
      </div>
      {reply && (
        <div className="rounded-2xl bg-surface px-3 py-2">
          <Markdown>{reply}</Markdown>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setForm(true)} className="btn-secondary">
          Log by form
        </button>
        <button type="button" onClick={() => setSkip((s) => !s)} className="btn-secondary" aria-expanded={skip}>
          {isFuture ? "Won't do it" : "Skipped"}
        </button>
      </div>
      {skip && (
        <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Session</span>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="field">
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Reason (optional)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="sore hamstrings" className="field" />
          </label>
          <button type="button" onClick={markSkipped} disabled={busy} className="btn-primary">
            Save as skipped
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
      {form && (
        <SetLogger
          date={date}
          initialKind={sessionType ?? "push"}
          exercises={exercises}
          onClose={() => setForm(false)}
          onSaved={() => router.refresh()}
        />
      )}
    </div>
  );
}

function SetLogger({
  date,
  initialKind,
  exercises,
  onClose,
  onSaved,
}: {
  date: string;
  initialKind: string;
  exercises: Ex[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [kind, setKind] = useState(initialKind);
  const names = exercises.filter((e) => e.session_type === kind).map((e) => e.name);
  const [rows, setRows] = useState<Row[]>([{ exercise_name: names[0] ?? "", weight: "", reps: "" }]);
  const [unit, setUnit] = useState<"lb" | "kg">("lb");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Per[] | null>(null);
  const set = (i: number, k: keyof Row, v: string) => setRows((r) => r.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function save() {
    const sets = [];
    for (const [i, r] of rows.entries()) {
      if (!r.exercise_name.trim() && !r.reps.trim()) continue;
      const weight = num(r.weight);
      const reps = num(r.reps);
      if (!r.exercise_name.trim()) return setError(`Set ${i + 1}: pick an exercise.`);
      if (Number.isNaN(weight) || Number.isNaN(reps) || reps == null || !Number.isInteger(reps))
        return setError(`Set ${i + 1}: weight and whole-number reps.`);
      sets.push({ exercise_name: r.exercise_name.trim(), weight, reps, unit });
    }
    if (!sets.length) return setError("Add at least one set.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/workouts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date, session_type: kind, status: "done", sets }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(j?.error ?? "Couldn't save.");
    setResult(j.per_exercise);
    onSaved();
  }

  return (
    <div className="fixed inset-0 z-20 flex items-end justify-center bg-black/40" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Log by form"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-[640px] flex-col gap-3 overflow-y-auto rounded-t-2xl bg-background p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Log by form</h2>
          <button type="button" onClick={onClose} className="min-h-11 min-w-11 text-muted" aria-label="Close">
            ✕
          </button>
        </div>
        {result ? (
          <>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1 font-medium">Exercise</th>
                  <th className="py-1 text-right font-medium">Done</th>
                  <th className="py-1 text-right font-medium">Next</th>
                </tr>
              </thead>
              <tbody>
                {result.map((p) => (
                  <tr key={p.name} className="border-t border-line">
                    <td className="py-1.5 pr-2">{p.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{p.sets_done}</td>
                    <td className="py-1.5 pl-2 text-right text-accent">{p.next_target}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button type="button" onClick={onClose} className="btn-primary">
              Done
            </button>
          </>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              <select value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Session" className="field">
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1">
                {(["lb", "kg"] as const).map((u) => (
                  <button
                    key={u}
                    type="button"
                    aria-pressed={unit === u}
                    onClick={() => setUnit(u)}
                    className={`min-h-12 rounded-xl border ${unit === u ? "border-accent bg-accent text-[var(--accent-fg)]" : "border-line"}`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>
            <datalist id="lifts">
              {exercises.map((e) => (
                <option key={e.name} value={e.name} />
              ))}
            </datalist>
            {rows.map((r, i) => (
              <div key={i} className="flex items-end gap-2">
                <label className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="text-xs text-muted">Set {i + 1}</span>
                  <input list="lifts" value={r.exercise_name} onChange={(e) => set(i, "exercise_name", e.target.value)} className="field w-full" />
                </label>
                <label className="flex w-20 flex-col gap-1">
                  <span className="text-xs text-muted">{unit}</span>
                  <input inputMode="decimal" value={r.weight} onChange={(e) => set(i, "weight", e.target.value)} className="field w-full" />
                </label>
                <label className="flex w-16 flex-col gap-1">
                  <span className="text-xs text-muted">reps</span>
                  <input inputMode="numeric" value={r.reps} onChange={(e) => set(i, "reps", e.target.value)} className="field w-full" />
                </label>
                <button
                  type="button"
                  onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : rs))}
                  className="min-h-12 min-w-8 text-muted"
                  aria-label={`Remove set ${i + 1}`}
                >
                  ✕
                </button>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setRows((rs) => [...rs, { ...rs[rs.length - 1], reps: "" }])} className="btn-secondary">
                + Same lift
              </button>
              <button
                type="button"
                onClick={() => {
                  const used = new Set(rows.map((r) => r.exercise_name));
                  setRows((rs) => [...rs, { exercise_name: names.find((n) => !used.has(n)) ?? "", weight: "", reps: "" }]);
                }}
                className="btn-secondary"
              >
                + Next lift
              </button>
            </div>
            {error && (
              <p role="alert" className="text-sm text-red-600 dark:text-red-400">
                {error}
              </p>
            )}
            <button type="button" onClick={save} disabled={busy} className="btn-primary">
              {busy ? "Saving…" : "Save session"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function DeleteWorkout({ workoutId }: { workoutId: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        if (!confirm) return setConfirm(true);
        setBusy(true);
        await fetch(`/api/workouts/${workoutId}`, { method: "DELETE" }).catch(() => null);
        setBusy(false);
        setConfirm(false);
        router.refresh();
      }}
      className="self-start text-sm text-red-600 dark:text-red-400"
    >
      {confirm ? "Tap again to delete this log" : "Delete this log"}
    </button>
  );
}

