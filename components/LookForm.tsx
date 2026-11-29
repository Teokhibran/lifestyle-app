"use client";

import { Moon, Smartphone, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Theme } from "@/lib/settings";

const OPTIONS: Array<{ value: Theme; title: string; sub: string; Icon: typeof Moon }> = [
  { value: "bright", title: "Bright", sub: "Bright and playful (default)", Icon: Sun },
  { value: "dark", title: "Dark", sub: "The dark game look", Icon: Moon },
  { value: "system", title: "Follow iPhone", sub: "Bright or dark with your phone", Icon: Smartphone },
];

// Settings → Look: theme and the name shown on Home.
export function LookForm({ theme: start, name: startName }: { theme: Theme; name: string }) {
  const router = useRouter();
  const [theme, setTheme] = useState<Theme>(start);
  const [name, setName] = useState(startName);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function save(patch: Record<string, unknown>) {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const j = await res?.json().catch(() => null);
      setMsg({ ok: false, text: j?.error ?? "Couldn't save. Check the connection." });
      return false;
    }
    setMsg({ ok: true, text: "Saved." });
    router.refresh();
    return true;
  }

  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2" disabled={busy}>
        <legend className="pb-2 text-sm font-semibold uppercase tracking-wide text-muted">Theme</legend>
        {OPTIONS.map((o) => (
          <label
            key={o.value}
            className={`card flex min-h-16 cursor-pointer items-center gap-3 px-4 py-2 ${theme === o.value ? "card-active" : ""}`}
          >
            <input
              type="radio"
              name="theme"
              value={o.value}
              checked={theme === o.value}
              onChange={async () => {
                const prev = theme;
                setTheme(o.value);
                if (!(await save({ theme: o.value }))) setTheme(prev);
              }}
              className="h-5 w-5 accent-[var(--accent)]"
            />
            <o.Icon className="h-5 w-5 text-muted" aria-hidden />
            <span className="flex flex-col">
              <span className="num font-semibold">{o.title}</span>
              <span className="text-sm text-muted">{o.sub}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          save({ display_name: name.trim() || null });
        }}
      >
        <label htmlFor="display_name" className="text-sm font-semibold uppercase tracking-wide text-muted">
          Your name on Home
        </label>
        <input id="display_name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="field" placeholder="From your email if empty" />
        <button type="submit" disabled={busy} className="btn-primary">
          Save name
        </button>
      </form>

      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-muted" : "text-danger"}`}>
          {msg.text}
        </p>
      )}
    </div>
  );
}
