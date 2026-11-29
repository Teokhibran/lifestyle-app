"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { XpTable } from "@/lib/game/xp";

// Settings → Game: partner visibility, sounds, and this person's XP values.
export function GameSettingsForm({ showToPartner, sounds, table }: { showToPartner: boolean; sounds: boolean; table: XpTable }) {
  const router = useRouter();
  const [show, setShow] = useState(showToPartner);
  const [snd, setSnd] = useState(sounds);
  const [xp, setXp] = useState<Record<string, string>>(Object.fromEntries(Object.entries(table).map(([k, r]) => [k, String(r.xp)])));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function patch(url: string, body: unknown) {
    const res = await fetch(url, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setMsg(res?.ok ? { ok: true, text: "Saved." } : { ok: false, text: j?.error ?? "Couldn't save." });
    if (res?.ok) router.refresh();
    return !!res?.ok;
  }

  const toggle = (label: string, sub: string, on: boolean, set: (v: boolean) => void, key: string) => (
    <label className="card flex min-h-16 items-center gap-3 px-4 py-2">
      <span className="flex-1">
        <span className="block font-black">{label}</span>
        <span className="block text-sm text-muted">{sub}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={on}
        onChange={async (e) => {
          const v = e.target.checked;
          set(v);
          if (!(await patch("/api/settings", { [key]: v }))) set(!v);
        }}
        className="h-6 w-6 accent-[var(--accent)]"
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-4">
      {toggle("Show my level to my partner", "Name, level, title and streaks only. Never food or weight.", show, setShow, "show_game_to_partner")}
      {toggle("Sounds", "Off by default.", snd, setSnd, "game_sounds")}
      <p className="text-sm text-muted">Animations follow the iPhone&apos;s Reduce Motion setting (Settings → Accessibility → Motion).</p>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const out: Record<string, number> = {};
          for (const [k, v] of Object.entries(xp)) {
            const n = Number(v);
            if (!Number.isInteger(n) || n < 0 || n > 1000) return setMsg({ ok: false, text: `${table[k as keyof XpTable].label}: whole number 0-1000.` });
            out[k] = n;
          }
          patch("/api/game/config", { xp_table: out });
        }}
      >
        <h2 className="pt-2 text-sm uppercase tracking-wide text-muted">XP values</h2>
        <ul className="card divide-y-2 divide-line">
          {Object.entries(table).map(([k, r]) => (
            <li key={k} className="flex items-center gap-3 px-4 py-2">
              <label htmlFor={`xp-${k}`} className="flex-1 text-sm">
                {r.label}
                {r.cap != null && <span className="block text-xs text-muted">daily cap {r.cap}</span>}
              </label>
              <input id={`xp-${k}`} inputMode="numeric" value={xp[k]} onChange={(e) => setXp({ ...xp, [k]: e.target.value })} className="field w-20 text-right" />
            </li>
          ))}
        </ul>
        <button type="submit" className="btn-primary">
          Save XP values
        </button>
      </form>
      <p className="text-sm text-muted">Titles every 5 levels: Rookie, Apprentice, Regular, Athlete, Veteran, Elite, Legend.</p>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-muted" : "text-danger"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
