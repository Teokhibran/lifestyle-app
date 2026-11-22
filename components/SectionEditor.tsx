"use client";

import { useState } from "react";

type Section = { key: string; title: string; body_md: string };

// Settings → Notes: one markdown box per blueprint section. Claude reads these (trimmed) on every message.
export function SectionEditor({ sections }: { sections: Section[] }) {
  return (
    <div className="flex flex-col gap-3">
      {sections.map((s) => (
        <One key={s.key} section={s} />
      ))}
    </div>
  );
}

function One({ section }: { section: Section }) {
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(section.body_md);
  const [saved, setSaved] = useState(section.body_md);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const words = body.split(/\s+/).filter(Boolean).length;

  async function save() {
    setBusy(true);
    setMsg(null);
    const res = await fetch(`/api/blueprint/${section.key}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body_md: body }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setMsg({ ok: false, text: (await res?.json().catch(() => null))?.error ?? "Couldn't save." });
    setSaved(body);
    setMsg({ ok: true, text: "Saved." });
  }

  return (
    <div className="rounded-xl border border-line">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-h-12 w-full items-center justify-between px-4 text-left">
        <span className="font-medium">{section.title}</span>
        <span className="text-sm text-muted">
          {words} words {open ? "▴" : "▾"}
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-2 px-4 pb-4">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={14} className="field py-3 font-mono text-sm leading-5" />
          {msg && <p className={`text-sm ${msg.ok ? "text-accent" : "text-red-600 dark:text-red-400"}`}>{msg.text}</p>}
          <button type="button" onClick={save} disabled={busy || body === saved} className="btn-primary">
            {busy ? "Saving…" : "Save"}
          </button>
        </div>
      )}
    </div>
  );
}
