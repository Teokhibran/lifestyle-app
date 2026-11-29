"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, Minus, Plus, Timer, Trophy, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { restSeconds, volume } from "@/lib/game/lifts";
import { XpLine, type GameLine } from "../game/XpLine";

export type LiveExercise = {
  id: string;
  name: string;
  sets: number | null;
  rep_min: number | null;
  rep_max: number | null;
  rep_note: string | null;
  step: number | null;
  per_side: boolean;
  assisted: boolean;
  level: number;
  target: { weight: number | null; reps: number | null; text: string | null } | null;
};
type Row = { weight: number | null; reps: number | null; done: boolean };
type Per = { name: string; done_as: string; sets_done: string; next_target: string; flag: string | null };

const fmtW = (w: number | null) => (w == null ? "–" : Number.isInteger(w) ? String(w) : w.toFixed(1));

// Set logger (docs/06 Train): targets prefilled, steppers, tap ✓ to finish a set and the rest timer runs.
// Kept on the phone while in progress, saved through /api/workouts (no Claude).
export function LiveSession({ date, sessionType, exercises }: { date: string; sessionType: string; exercises: LiveExercise[] }) {
  const router = useRouter();
  const key = `live-session-${date}-${sessionType}`;
  const fresh = (): Row[][] =>
    exercises.map((e) => Array.from({ length: e.sets ?? 3 }, () => ({ weight: e.target?.weight ?? null, reps: e.target?.reps ?? e.rep_min ?? null, done: false })));
  const [rows, setRows] = useState<Row[][]>(fresh);
  const [started, setStarted] = useState(false);
  const [unit, setUnit] = useState<"lb" | "kg">("lb");
  const [rest, setRest] = useState<{ until: number; total: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<{ per: Per[]; game: GameLine | null; volume: number } | null>(null);
  const loaded = useRef(false);

  // Restore an unfinished session (e.g. the app was closed between sets).
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    const raw = localStorage.getItem(key);
    if (!raw) return;
    try {
      const saved = JSON.parse(raw) as { rows: Row[][]; unit: "lb" | "kg" };
      if (saved.rows?.length === exercises.length) {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- restoring browser-only state after mount
        setRows(saved.rows);
        setUnit(saved.unit ?? "lb");
        setStarted(true);
      }
    } catch {}
  }, [key, exercises.length]);
  useEffect(() => {
    if (started && !summary) localStorage.setItem(key, JSON.stringify({ rows, unit }));
  }, [rows, unit, started, summary, key]);
  useEffect(() => {
    if (!rest) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [rest]);
  const left = rest ? Math.max(0, Math.ceil((rest.until - now) / 1000)) : 0;
  useEffect(() => {
    if (rest && left === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- timer finished
      setRest(null);
    }
  }, [rest, left]);

  const update = (i: number, j: number, patch: Partial<Row>) => setRows((r) => r.map((sets, a) => (a === i ? sets.map((s, b) => (b === j ? { ...s, ...patch } : s)) : sets)));

  function toggle(i: number, j: number) {
    const s = rows[i][j];
    update(i, j, { done: !s.done });
    if (!s.done) {
      const total = restSeconds(i);
      setRest({ until: Date.now() + total * 1000, total });
      setNow(Date.now());
    }
  }

  async function finish() {
    const sets = exercises.flatMap((e, i) =>
      rows[i]
        .map((s, j) => ({ s, j }))
        .filter(({ s }) => s.done && s.reps != null)
        .map(({ s, j }) => ({ exercise_name: e.name, set_no: j + 1, weight: s.weight, reps: s.reps, unit })),
    );
    if (!sets.length) return setError("Tick at least one set first.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/workouts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date, session_type: sessionType, status: "done", sets }) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(j?.error ?? "Couldn't save. Your sets are kept on this phone; try again.");
    localStorage.removeItem(key);
    const vol = volume(exercises.flatMap((e, i) => rows[i].filter((s) => s.done).map((s) => ({ ...s, perSide: e.per_side }))));
    setSummary({ per: j.per_exercise ?? [], game: j.game ?? null, volume: vol });
    setRest(null);
  }

  if (summary) {
    const prs = (summary.game?.paid ?? []).filter((p) => p.note?.startsWith("PR:"));
    return (
      <div className="card card-done flex flex-col gap-3 p-4" role="status">
        <h2 className="text-xl">Session saved</h2>
        <div className="num text-sm text-muted">
          Volume {summary.volume.toLocaleString("en-US")} {unit}
        </div>
        {prs.map((p) => (
          <motion.div key={p.note} className="flex items-center gap-2 rounded-2xl bg-gold px-3 py-2 font-black text-[#422006]" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>
            <Trophy className="h-5 w-5" aria-hidden /> {p.note}
          </motion.div>
        ))}
        <ul className="flex flex-col gap-1 text-sm">
          {summary.per.map((p) => (
            <li key={p.done_as} className="flex justify-between gap-3">
              <span>{p.done_as}</span>
              <span className="text-right text-link">{p.next_target}</span>
            </li>
          ))}
        </ul>
        {summary.game && <XpLine game={summary.game} />}
        <button type="button" className="btn-primary" onClick={() => router.refresh()}>
          Done
        </button>
      </div>
    );
  }

  if (!started)
    return (
      <button type="button" className="btn-primary min-h-14 bg-train text-white" onClick={() => setStarted(true)}>
        Start · set logger
      </button>
    );

  const doneCount = rows.flat().filter((s) => s.done).length;
  return (
    <div className="flex flex-col gap-3">
      <AnimatePresence>
        {rest && (
          <motion.div
            className="card sticky top-2 z-10 flex items-center gap-3 p-3"
            style={{ background: "var(--water-tint)", borderColor: "var(--water)" }}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            role="timer"
            aria-live="off"
          >
            <Timer className="h-6 w-6 shrink-0 text-water-ink" aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="num text-2xl text-water-ink">
                {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
              </span>
              <div className="h-2 overflow-hidden rounded-full bg-track">
                <div className="h-full rounded-full bg-water" style={{ width: `${(left / rest.total) * 100}%` }} />
              </div>
            </div>
            <button type="button" aria-label="15 seconds less" className="btn-secondary px-2" onClick={() => setRest((r) => r && { ...r, until: r.until - 15000 })}>
              −15
            </button>
            <button type="button" aria-label="15 seconds more" className="btn-secondary px-2" onClick={() => setRest((r) => r && { ...r, until: r.until + 15000, total: r.total + 15 })}>
              +15
            </button>
            <button type="button" aria-label="Skip rest" className="flex min-h-11 min-w-11 items-center justify-center text-muted" onClick={() => setRest(null)}>
              <X className="h-5 w-5" aria-hidden />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-center justify-between">
        <span className="text-sm text-muted">{doneCount} sets done</span>
        <div className="flex gap-1" role="group" aria-label="Unit">
          {(["lb", "kg"] as const).map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(u)} className={`min-h-11 rounded-xl px-3 font-black ${unit === u ? "bg-accent text-white" : "text-muted"}`}>
              {u}
            </button>
          ))}
        </div>
      </div>

      {exercises.map((e, i) => (
        <div key={e.id} className="card flex flex-col gap-2 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-black">{e.name}</div>
              <div className="text-[13px] text-muted">
                {e.target?.text ?? `${e.sets ?? 3} x ${e.rep_min ?? ""}-${e.rep_max ?? ""}`}
                {e.rep_note ? ` · ${e.rep_note}` : ""}
                {e.per_side ? " · per side" : ""}
                {e.assisted ? " · assistance (less is better)" : ""}
              </div>
            </div>
            <span className="num shrink-0 rounded-lg bg-accent-tint px-2 py-0.5 text-xs text-link">Lv {e.level}</span>
          </div>
          {rows[i].map((s, j) => (
            <div key={j} className={`flex items-center gap-2 rounded-2xl px-1 py-1 ${s.done ? "bg-[var(--done-bg)]" : ""}`}>
              <span className="num w-5 text-center text-sm text-muted">{j + 1}</span>
              <Stepper label={`${e.name} set ${j + 1} weight`} value={s.weight} step={e.step ?? (unit === "kg" ? 2.5 : 5)} onChange={(v) => update(i, j, { weight: v })} suffix={unit} />
              <Stepper label={`${e.name} set ${j + 1} reps`} value={s.reps} step={1} onChange={(v) => update(i, j, { reps: v == null ? null : Math.round(v) })} suffix="reps" />
              <button
                type="button"
                aria-label={`${s.done ? "Undo" : "Complete"} set ${j + 1}`}
                aria-pressed={s.done}
                onClick={() => toggle(i, j)}
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-b-4 ${s.done ? "border-black/25 bg-protein text-white" : "border-line bg-surface-2 text-muted"}`}
              >
                <Check className="h-6 w-6" strokeWidth={3} aria-hidden />
              </button>
            </div>
          ))}
          <button type="button" className="self-start text-sm text-link" onClick={() => setRows((r) => r.map((sets, a) => (a === i ? [...sets, { ...(sets[sets.length - 1] ?? { weight: null, reps: null }), done: false }] : sets)))}>
            + Add set
          </button>
        </div>
      ))}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button type="button" disabled={busy} onClick={finish} className="btn-primary min-h-14 bg-train text-white">
        {busy ? "Saving…" : "Finish session"}
      </button>
      <button
        type="button"
        className="self-center text-sm text-muted"
        onClick={() => {
          localStorage.removeItem(key);
          setRows(fresh());
          setStarted(false);
          setRest(null);
        }}
      >
        Discard
      </button>
    </div>
  );
}

function Stepper({ label, value, step, onChange, suffix }: { label: string; value: number | null; step: number; onChange: (v: number | null) => void; suffix: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center rounded-xl border-2 border-line bg-surface-2">
      <button type="button" aria-label={`${label} down`} className="flex h-11 w-9 shrink-0 items-center justify-center text-muted" onClick={() => onChange(Math.max(0, (value ?? 0) - step))}>
        <Minus className="h-4 w-4" aria-hidden />
      </button>
      <input
        aria-label={label}
        inputMode="decimal"
        value={value == null ? "" : fmtW(value)}
        onChange={(e) => {
          const t = e.target.value.replace(",", ".").trim();
          const n = Number(t);
          onChange(t === "" ? null : Number.isFinite(n) ? n : value);
        }}
        className="num w-full min-w-0 bg-transparent text-center text-base outline-none"
      />
      <span className="sr-only">{suffix}</span>
      <button type="button" aria-label={`${label} up`} className="flex h-11 w-9 shrink-0 items-center justify-center text-muted" onClick={() => onChange((value ?? 0) + step)}>
        <Plus className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
