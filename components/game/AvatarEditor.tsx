"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AVATAR_COLORS, Avatar, type AvatarLook } from "../home/Avatar";
import { GEAR } from "@/lib/game/levels";

// Profile → customise: preset, shirt colour, unlocked gear.
export function AvatarEditor({ look, level }: { look: AvatarLook; level: number }) {
  const router = useRouter();
  const [v, setV] = useState<{ preset: number; color: string; gear: string[] }>({ preset: look.preset ?? 0, color: look.color ?? AVATAR_COLORS[0], gear: look.gear ?? ["headband"] });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    const res = await fetch("/api/game/avatar", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(v) }).catch(() => null);
    setBusy(false);
    setMsg(res?.ok ? "Saved." : "Couldn't save.");
    if (res?.ok) router.refresh();
  }

  return (
    <details className="card p-4">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-black">
        Customise avatar <span className="text-link">›</span>
      </summary>
      <div className="flex flex-col gap-4 pt-2">
        <div className="flex justify-center">
          <Avatar size={96} look={v} />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-sm text-muted">Look</legend>
          <div className="grid grid-cols-6 gap-2">
            {[0, 1, 2, 3, 4, 5].map((p) => (
              <button key={p} type="button" aria-label={`Preset ${p + 1}`} aria-pressed={v.preset === p} onClick={() => setV({ ...v, preset: p })} className={`rounded-2xl border-2 p-0.5 ${v.preset === p ? "border-accent" : "border-transparent"}`}>
                <Avatar size={44} look={{ ...v, preset: p }} />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-sm text-muted">Colour</legend>
          <div className="flex gap-2">
            {AVATAR_COLORS.map((c) => (
              <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={v.color === c} onClick={() => setV({ ...v, color: c })} className={`h-11 w-11 rounded-full border-4 ${v.color === c ? "border-foreground" : "border-transparent"}`} style={{ background: c }} />
            ))}
          </div>
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="pb-1 text-sm text-muted">Gear</legend>
          <div className="grid grid-cols-2 gap-2">
            {[...GEAR, ...(look.loot ?? []).map((l) => ({ key: l, label: `${l.charAt(0).toUpperCase()}${l.slice(1)} (boss loot)`, level: 1 }))].map((g) => {
              const locked = level < g.level;
              const on = v.gear.includes(g.key);
              return (
                <label key={g.key} className={`card flex min-h-11 items-center gap-2 px-3 ${locked ? "opacity-50" : ""}`}>
                  <input type="checkbox" disabled={locked} checked={on && !locked} onChange={() => setV({ ...v, gear: on ? v.gear.filter((x) => x !== g.key) : [...v.gear, g.key] })} className="h-5 w-5 accent-[var(--accent)]" />
                  {g.label}
                  {locked && <span className="text-xs text-muted">LV {g.level}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>
        <button type="button" disabled={busy} onClick={save} className="btn-primary">
          Save avatar
        </button>
        {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      </div>
    </details>
  );
}
