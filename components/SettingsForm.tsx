"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { WEEKDAY_KEYS } from "@/lib/dates";
import { SESSION_TYPES } from "@/lib/settings";

export type Field =
  | { kind: "number"; name: string; label: string; unit?: string; integer?: boolean; hint?: string }
  | { kind: "text"; name: string; label: string; hint?: string; list?: string[]; upper?: boolean }
  | { kind: "rates"; name: string; label: string; hint?: string }
  | { kind: "schedule"; name: string; label: string }
  | { kind: "days"; name: string; label: string; hint?: string };

type Values = Record<string, unknown>;

const DAY_NAMES: Record<string, string> = {
  sun: "Sunday",
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
};

function initialDraft(fields: Field[], values: Values): Record<string, unknown> {
  const d: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name];
    if (f.kind === "number" || f.kind === "text") d[f.name] = v == null ? "" : String(v);
    else if (f.kind === "rates")
      d[f.name] = Object.entries((v ?? {}) as Record<string, number>)
        .map(([k, r]) => `${k} ${r}`)
        .join("\n");
    else if (f.kind === "schedule") d[f.name] = { ...((v ?? {}) as Record<string, string>) };
    else if (f.kind === "days") d[f.name] = [...((v ?? []) as string[])];
  }
  return d;
}

function toPatch(fields: Field[], d: Record<string, unknown>): { patch?: Values; error?: string } {
  const patch: Values = {};
  for (const f of fields) {
    const v = d[f.name];
    if (f.kind === "number") {
      const raw = String(v).trim().replace(",", ".");
      if (raw === "") patch[f.name] = null;
      else {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0) return { error: `${f.label}: enter a number.` };
        if (f.integer && !Number.isInteger(n)) return { error: `${f.label}: enter a whole number.` };
        patch[f.name] = n;
      }
    } else if (f.kind === "text") {
      patch[f.name] = String(v).trim();
    } else if (f.kind === "rates") {
      const rates: Record<string, number> = {};
      for (const line of String(v).split(/\n|,/)) {
        const t = line.trim();
        if (!t) continue;
        const m = /^([A-Za-z]{3})\s*[=: ]\s*([0-9.]+)$/.exec(t);
        if (!m || !(Number(m[2]) > 0)) return { error: `Rates: can't read "${t}". Use lines like "EUR 1.08".` };
        rates[m[1].toUpperCase()] = Number(m[2]);
      }
      patch[f.name] = rates;
    } else {
      patch[f.name] = v;
    }
  }
  return { patch };
}

export function SettingsForm({ fields, values }: { fields: Field[]; values: Values }) {
  const router = useRouter();
  const [draft, setDraft] = useState(() => initialDraft(fields, values));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (name: string, v: unknown) => {
    setMsg(null);
    setDraft((d) => ({ ...d, [name]: v }));
  };

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const { patch, error } = toPatch(fields, draft);
    if (error || !patch) return setMsg({ ok: false, text: error ?? "Check the fields." });
    setBusy(true);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const j = await res?.json().catch(() => null);
      return setMsg({ ok: false, text: j?.error ?? "Could not save. Check your connection." });
    }
    setMsg({ ok: true, text: "Saved." });
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-4">
      {fields.map((f) => {
        const hint = "hint" in f && f.hint ? <span className="text-xs text-muted">{f.hint}</span> : null;
        if (f.kind === "number")
          return (
            <label key={f.name} className="flex flex-col gap-1">
              <span className="text-sm text-muted">{f.label}</span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode={f.integer ? "numeric" : "decimal"}
                  value={String(draft[f.name])}
                  onChange={(e) => set(f.name, e.target.value)}
                  className="field min-w-0 flex-1"
                  placeholder="–"
                />
                {f.unit && <span className="w-12 text-sm text-muted">{f.unit}</span>}
              </div>
              {hint}
            </label>
          );
        if (f.kind === "text")
          return (
            <label key={f.name} className="flex flex-col gap-1">
              <span className="text-sm text-muted">{f.label}</span>
              <input
                type="text"
                value={String(draft[f.name])}
                onChange={(e) => set(f.name, f.upper ? e.target.value.toUpperCase() : e.target.value)}
                list={f.list ? `${f.name}-list` : undefined}
                autoCapitalize="none"
                autoCorrect="off"
                className="field"
              />
              {f.list && (
                <datalist id={`${f.name}-list`}>
                  {f.list.map((o) => (
                    <option key={o} value={o} />
                  ))}
                </datalist>
              )}
              {hint}
            </label>
          );
        if (f.kind === "rates")
          return (
            <label key={f.name} className="flex flex-col gap-1">
              <span className="text-sm text-muted">{f.label}</span>
              <textarea
                value={String(draft[f.name])}
                onChange={(e) => set(f.name, e.target.value)}
                rows={4}
                autoCapitalize="characters"
                autoCorrect="off"
                className="field py-3 font-mono"
              />
              {hint}
            </label>
          );
        if (f.kind === "schedule") {
          const sched = draft[f.name] as Record<string, string>;
          return (
            <fieldset key={f.name} className="flex flex-col gap-2">
              <legend className="pb-1 text-sm text-muted">{f.label}</legend>
              {WEEKDAY_KEYS.map((day) => (
                <label key={day} className="flex items-center gap-3">
                  <span className="w-28">{DAY_NAMES[day]}</span>
                  <select
                    value={sched[day] ?? "rest"}
                    onChange={(e) => set(f.name, { ...sched, [day]: e.target.value })}
                    className="field flex-1"
                  >
                    {SESSION_TYPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </fieldset>
          );
        }
        const days = draft[f.name] as string[];
        return (
          <fieldset key={f.name} className="flex flex-col gap-1">
            <legend className="pb-1 text-sm text-muted">{f.label}</legend>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_KEYS.map((day) => {
                const on = days.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    onClick={() =>
                      set(
                        f.name,
                        on ? days.filter((x) => x !== day) : WEEKDAY_KEYS.filter((x) => x === day || days.includes(x)),
                      )
                    }
                    className={`min-h-11 min-w-12 rounded-xl border px-3 capitalize ${
                      on ? "border-accent bg-accent text-[var(--accent-fg)]" : "border-line"
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            {hint}
          </fieldset>
        );
      })}

      {msg && (
        <p
          role={msg.ok ? "status" : "alert"}
          className={`text-sm ${msg.ok ? "text-accent" : "text-red-600 dark:text-red-400"}`}
        >
          {msg.text}
        </p>
      )}
      <button type="submit" disabled={busy} className="btn-primary">
        {busy ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
