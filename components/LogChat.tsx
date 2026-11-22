"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Markdown } from "./Markdown";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  entry_ids?: string[];
  created_at?: string;
  failed?: boolean;
};

// The Log conversation for one day, with the composer pinned above the tab bar.
export function LogChat({ date, initial }: { date: string; initial: ChatMessage[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<ChatMessage | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);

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

  async function send(body: string) {
    const t = body.trim();
    if (!t || busy) return;
    setError(null);
    setFailed(null);
    setBusy(true);
    const temp: ChatMessage = { id: `tmp-${Date.now()}`, role: "user", content: t };
    setMessages((m) => [...m, temp]);
    setText("");
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: t, date }),
    }).catch(() => null);
    const j = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const kept: ChatMessage = { ...(j?.userMessage ?? temp), failed: true };
      setMessages((m) => m.map((x) => (x.id === temp.id ? kept : x)));
      setFailed(kept);
      setError(j?.error ?? "Couldn't send. Check your connection.");
      return;
    }
    setMessages((m) => [...m.filter((x) => x.id !== temp.id), j.userMessage, j.message]);
  }

  return (
    <>
      <div className="flex flex-col gap-3 pb-28">
        {messages.length === 0 && !busy && (
          <p className="text-muted">Type what you ate, lifted or weigh. Or send a receipt.</p>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="flex justify-end">
              <p
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-3 py-2 text-[var(--accent-fg)] ${
                  m.failed ? "opacity-60" : ""
                }`}
              >
                {m.content}
              </p>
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
        {busy && (
          <div className="flex gap-1 self-start rounded-2xl bg-surface px-4 py-3" aria-label="Claude is thinking">
            {[0, 150, 300].map((d) => (
              <span
                key={d}
                className="h-2 w-2 animate-bounce rounded-full bg-muted"
                style={{ animationDelay: `${d}ms` }}
              />
            ))}
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-2 text-sm text-red-600 dark:text-red-400">
            <span>{error}</span>
            {failed && (
              <button
                type="button"
                className="min-h-11 px-2 text-accent"
                onClick={() => {
                  setMessages((m) => m.filter((x) => x.id !== failed.id));
                  send(failed.content);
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
        <div className="mx-auto flex max-w-[640px] items-end gap-2 px-4 py-2">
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
            placeholder="2 eggs, toast, banana…"
            aria-label="Message"
            className="field min-w-0 flex-1 resize-none py-3 leading-6"
          />
          <button type="submit" disabled={busy || !text.trim()} className="btn-primary min-w-16">
            Send
          </button>
        </div>
      </form>
    </>
  );
}
