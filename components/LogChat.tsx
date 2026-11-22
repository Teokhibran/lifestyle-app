"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Markdown } from "./Markdown";
import { resizeImage } from "@/lib/image";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  entry_ids?: string[];
  created_at?: string;
  image_path?: string | null;
  image_url?: string | null; // signed link (1 hour) or a local preview
  failed?: boolean;
};

type Photo = { file: File; preview: string };
export type PlanMode = "start_week" | "wrap" | "blueprint";
const MODE_LABEL: Record<PlanMode, string> = { start_week: "Start week", wrap: "Wrap", blueprint: "Blueprint" };
const MODE_HINT: Record<PlanMode, string> = {
  start_week: "Send a fridge or pantry photo, or what's left, plus busy days or meals out. Or just say go.",
  wrap: "Say go, or add anything the numbers can't see (leftovers, how the week felt).",
  blueprint: "Say go. Claude asks up to 6 questions, then proposes changes for you to approve.",
};
const SAVED_LINK: Record<string, string> = { plan: "Plan saved", wrap: "Wrap saved", proposal: "Proposal ready to review" };
type Retry = { text: string; imagePath: string | null; preview: string | null };

// The Log conversation for one day, with the composer pinned above the tab bar.
export function LogChat({
  date,
  initial,
  mode: startMode = null,
  week = null,
  weekText = null,
}: {
  date: string;
  initial: ChatMessage[];
  mode?: PlanMode | null;
  week?: string | null; // the week a planning mode is about
  weekText?: string | null; // "Week of Nov 22"
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [mode, setMode] = useState<PlanMode | null>(startMode);
  const [saved, setSaved] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [busy, setBusy] = useState<null | "upload" | "claude">(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<Retry | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, busy]);

  // Grow the box up to 4 lines.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 4 * 24 + 24)}px`;
  }, [text]);

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same photo again
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("That isn't a photo.");
    setError(null);
    setPhoto({ file, preview: URL.createObjectURL(file) });
  }

  async function upload(file: File): Promise<string> {
    const small = await resizeImage(file).catch(() => null);
    if (!small) throw new Error("Couldn't read that photo. Try another one.");
    const form = new FormData();
    form.append("file", new File([small], "photo.jpg", { type: "image/jpeg" }));
    const res = await fetch("/api/upload", { method: "POST", body: form }).catch(() => null);
    const j = await res?.json().catch(() => null);
    if (!res?.ok || !j?.path) throw new Error(j?.error ?? "Couldn't upload the photo. Check your connection.");
    return j.path as string;
  }

  async function send(body: string, again?: Retry) {
    const t = body.trim();
    const pic = again ? null : photo;
    if ((!t && !pic && !again?.imagePath) || busy) return;
    setError(null);
    setRetry(null);
    const preview = again?.preview ?? pic?.preview ?? null;
    const temp: ChatMessage = { id: `tmp-${Date.now()}`, role: "user", content: t, image_url: preview };
    setMessages((m) => [...m, temp]);
    setText("");
    setPhoto(null);

    let imagePath = again?.imagePath ?? null;
    if (pic) {
      setBusy("upload");
      try {
        imagePath = await upload(pic.file);
      } catch (e) {
        setBusy(null);
        setMessages((m) => m.filter((x) => x.id !== temp.id));
        setText(t);
        setPhoto(pic);
        return setError(e instanceof Error ? e.message : "Couldn't upload the photo.");
      }
    }

    setBusy("claude");
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: t, imagePath, date, mode: mode ?? "log", weekStart: mode ? week : null }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(null);
    if (!res?.ok) {
      const kept: ChatMessage = { ...temp, ...(j?.userMessage ?? {}), image_url: preview, failed: true };
      setMessages((m) => m.map((x) => (x.id === temp.id ? kept : x)));
      setRetry({ text: t, imagePath, preview });
      setError(j?.error ?? "Couldn't send. Check your connection.");
      return;
    }
    setMessages((m) => [
      ...m.filter((x) => x.id !== temp.id),
      { ...j.userMessage, image_url: preview ?? j.userMessage.image_url },
      j.message,
    ]);
    // A plan, wrap or proposal ends the planning mode; a question keeps it going.
    if (mode && j.saved) {
      setSaved(j.saved);
      setMode(null);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3 pb-28">
        {mode && (
          <div className="flex items-start gap-2 rounded-xl border border-accent px-3 py-2">
            <span className="min-w-0 flex-1 text-sm">
              <strong>{MODE_LABEL[mode]}</strong>
              {mode !== "blueprint" && weekText ? ` · ${weekText}` : ""}
              <span className="block text-muted">{MODE_HINT[mode]}</span>
            </span>
            <Link href="/log" onClick={() => setMode(null)} className="min-h-11 min-w-11 text-center leading-[2.75rem] text-muted" aria-label="Leave planning">
              ✕
            </Link>
          </div>
        )}
        {messages.length === 0 && !busy && (
          <p className="text-muted">Type what you ate, lifted or weigh. Or send a photo of a receipt or a meal.</p>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className={`flex flex-col items-end gap-1 ${m.failed ? "opacity-60" : ""}`}>
              {(m.image_url || m.image_path) &&
                (m.image_url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived private link
                  <img src={m.image_url} alt="Photo you sent" className="max-h-56 max-w-[70%] rounded-2xl object-cover" />
                ) : (
                  <span className="rounded-2xl bg-surface px-3 py-2 text-sm text-muted">Photo</span>
                ))}
              {m.content && (
                <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3 py-2 text-[var(--accent-fg)]">
                  {m.content}
                </p>
              )}
            </div>
          ) : (
            <div key={m.id} className="flex flex-col gap-1">
              <div className="max-w-full rounded-2xl rounded-bl-md bg-surface px-3 py-2">
                <Markdown>{m.content}</Markdown>
              </div>
              {!!m.entry_ids?.length && (
                <Link href={`/today?date=${date}`} className="self-start px-1 text-sm text-accent">
                  Edit {m.entry_ids.length === 1 ? "row" : `${m.entry_ids.length} rows`}
                </Link>
              )}
            </div>
          ),
        )}
        {saved && (
          <Link href={week ? `/plan?week=${week}` : "/plan"} className="btn-primary flex items-center justify-center">
            {SAVED_LINK[saved] ?? "Saved"} · Open Plan ›
          </Link>
        )}
        {busy && (
          <div className="flex items-center gap-2 self-start rounded-2xl bg-surface px-4 py-3" aria-label="Working">
            {busy === "upload" ? (
              <span className="text-sm text-muted">Uploading photo…</span>
            ) : (
              [0, 150, 300].map((d) => (
                <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
              ))
            )}
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-2 text-sm text-red-600 dark:text-red-400">
            <span>{error}</span>
            {retry && (
              <button
                type="button"
                className="min-h-11 px-2 text-accent"
                onClick={() => {
                  setMessages((m) => m.filter((x) => !x.failed));
                  send(retry.text, retry);
                }}
              >
                Retry
              </button>
            )}
          </div>
        )}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
        className="fixed inset-x-0 z-10 border-t border-line bg-background/95 backdrop-blur"
        style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-[640px] flex-col gap-2 px-4 py-2">
          {photo && (
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
              <img src={photo.preview} alt="Photo to send" className="h-14 w-14 rounded-lg object-cover" />
              <span className="flex-1 text-sm text-muted">Add a note (optional), e.g. &quot;for next week&quot;</span>
              <button
                type="button"
                onClick={() => setPhoto(null)}
                className="min-h-11 min-w-11 text-muted"
                aria-label="Remove photo"
              >
                ✕
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <input ref={fileRef} type="file" accept="image/*" onChange={pick} className="hidden" aria-hidden tabIndex={-1} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={!!busy}
              aria-label="Add a photo"
              className="flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-line text-muted"
            >
              <svg viewBox="0 0 24 24" aria-hidden className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" strokeLinejoin="round" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </button>
            <textarea
              ref={boxRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  send(text);
                }
              }}
              rows={1}
              placeholder={photo ? "Note…" : mode ? "Type here, or say go" : "2 eggs, toast, banana…"}
              aria-label="Message"
              className="field min-w-0 flex-1 resize-none py-3 leading-6"
            />
            <button type="submit" disabled={!!busy || (!text.trim() && !photo)} className="btn-primary min-w-16">
              Send
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
