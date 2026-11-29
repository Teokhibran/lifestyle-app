"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type H = { id: string; name: string; xp: number; schedule: { type: string; days?: string[]; times?: number }; check_type: string; target_number: number | null; stat_key: string | null; active: boolean };
const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

// Settings → Habits (docs/10): name, schedule, XP, stat, tap or number. They show as quests on Home.
export function HabitsForm({ habits }: { habits: H[] }) {
  const router = useRouter();
  const [f, setF] = useState({ name: "", type: "daily", days: [] as string[], times: "3", xp: "15", check: "tap", target: "", stat: "dis" });
  const [msg, setMsg] = useState<string | null>(null);

  async function add() {
    const schedule = f.type === "days" ? { type: "days", days: f.days } : f.type === "weekly" ? { type: "weekly", times: Number(f.times) } : { type: "daily" };
    const r = await fetch("/api/habits", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: f.name, schedule, xp: Number(f.xp), check_type: f.check, target_number: f.check === "number" && f.target ? Number(f.target) : null, stat_key: f.stat }),
    }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setMsg(j?.error ?? "Couldn't add it.");
    setF({ ...f, name: "", target: "" });
    setMsg("Added. It shows as a quest on Home when it's due.");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-2">
        {habits.map((h) => (
          <li key={h.id} className={`card flex items-center justify-between gap-2 p-3 ${h.active ? "" : "opacity-50"}`}>
            <span>
              <span className="block font-black">{h.name}</span>
              <span className="text-xs text-muted">
                {h.schedule.type === "days" ? h.schedule.days?.join(", ") : h.schedule.type === "weekly" ? `${h.schedule.times}× a week` : "daily"} · +{h.xp} XP
                {h.check_type === "number" && h.target_number ? ` · target ${h.target_number}` : ""}
              </span>
            </span>
            <button
              type="button"
              className="btn-secondary min-h-10 px-3 text-xs"
              onClick={async () => {
                await fetch(`/api/habits/${h.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ active: !h.active }) });
                router.refresh();
              }}
            >
              {h.active ? "Pause" : "Resume"}
            </button>
          </li>
        ))}
      </ul>
      <form
        className="card flex flex-col gap-2 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <h2 className="text-lg">New habit</h2>
        <input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Read 20 min" aria-label="Habit name" className="field" required />
        <div className="grid grid-cols-3 gap-1" role="group" aria-label="Schedule">
          {[["daily", "Daily"], ["days", "Days"], ["weekly", "x / week"]].map(([v, l]) => (
            <button key={v} type="button" aria-pressed={f.type === v} onClick={() => setF({ ...f, type: v })} className={`min-h-11 rounded-xl text-sm font-black ${f.type === v ? "bg-accent text-white" : "bg-surface-2"}`}>
              {l}
            </button>
          ))}
        </div>
        {f.type === "days" && (
          <div className="grid grid-cols-7 gap-1">
            {DAYS.map((d) => (
              <button key={d} type="button" aria-pressed={f.days.includes(d)} onClick={() => setF({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] })} className={`min-h-11 rounded-xl text-xs font-black capitalize ${f.days.includes(d) ? "bg-accent text-white" : "bg-surface-2"}`}>
                {d.slice(0, 2)}
              </button>
            ))}
          </div>
        )}
        {f.type === "weekly" && <input value={f.times} onChange={(e) => setF({ ...f, times: e.target.value })} inputMode="numeric" aria-label="Times per week" className="field" />}
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1 text-sm">
            XP
            <input value={f.xp} onChange={(e) => setF({ ...f, xp: e.target.value })} inputMode="numeric" className="field" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Feeds stat
            <select value={f.stat} onChange={(e) => setF({ ...f, stat: e.target.value })} className="field">
              {["str", "end", "nut", "dis", "chef", "gold"].map((s) => (
                <option key={s} value={s}>
                  {s.toUpperCase()}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-1" role="group" aria-label="Check type">
          {[["tap", "Tap"], ["number", "Number"]].map(([v, l]) => (
            <button key={v} type="button" aria-pressed={f.check === v} onClick={() => setF({ ...f, check: v })} className={`min-h-11 rounded-xl text-sm font-black ${f.check === v ? "bg-accent text-white" : "bg-surface-2"}`}>
              {l}
            </button>
          ))}
        </div>
        {f.check === "number" && <input value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} inputMode="decimal" placeholder="Target, e.g. 20 (minutes)" aria-label="Target number" className="field" />}
        <button type="submit" className="btn-primary">
          Add habit
        </button>
        {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      </form>
    </div>
  );
}
