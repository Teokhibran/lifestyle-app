"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Markdown } from "./Markdown";
import { XpLine, type GameLine } from "./game/XpLine";
import { BossFight } from "./game/BossFight";
import { resizeImage } from "@/lib/image";
import { dequeue, enqueue, queued, tryFetch, update, type Queued } from "@/lib/outbox";
import { clearPendingPhoto, peekPendingPhoto } from "@/lib/pending-photo";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  entry_ids?: string[];
  created_at?: string;
  image_path?: string | null;
  image_url?: string | null; // signed link (1 hour) or a local preview
  image_urls?: Array<string | null>; // several photos in one message
  image_paths?: string[] | null;
  failed?: boolean;
  queued?: boolean; // waiting on the phone for a connection
  game?: GameLine | null; // XP this message earned (shown live, not stored)
};

type Photo = { file: File; preview: string };
export type PlanMode = "start_week" | "wrap" | "blueprint";
const MODE_LABEL: Record<PlanMode, string> = { start_week: "Start week", wrap: "Wrap", blueprint: "Blueprint" };
const MODE_HINT: Record<PlanMode, string> = {
  start_week: "Send a fridge or pantry photo, or what's left, plus busy days or meals out. Or just say go.",
  wrap: "Say go, or add anything the numbers can't see (leftovers, how the week felt).",
  blueprint: "Say go. Claude asks up to 6 questions, then proposes changes for you to approve.",
};
const START: Record<PlanMode, { title: (week: string | null) => string; text: string; button: string; go: string }> = {
  start_week: {
    title: (w) => `Plan the ${w ? w.replace(/^Week/, "week") : "week"}`,
    text: "A photo of your fridge or pantry lets the plan use up what's left. You get training by day, 2-3 batch recipes and a grocery list within your budget.",
    button: "Plan without a photo",
    go: "Go. No stock photo this time.",
  },
  wrap: {
    title: (w) => `Wrap the ${w ? w.replace(/^Week/, "week") : "week"}`,
    text: "A short summary from the app's numbers: calories and protein, spend, weight, sessions, and one change for next week.",
    button: "Wrap the week",
    go: "Go.",
  },
  blueprint: {
    title: () => "Review targets and program",
    text: "Claude asks up to 6 questions, then proposes changes. Nothing changes until you approve them on the Plan tab.",
    button: "Start the review",
    go: "Go.",
  },
};
const SAVED_LINK: Record<string, string> = { plan: "Plan saved", wrap: "Wrap saved", proposal: "Proposal ready to review" };
type Retry = { text: string; imagePaths: string[]; previews: string[] };
const MAX_PHOTOS = 6;
const blobsOf = (q: Queued): Blob[] => (q.images?.length ? q.images : q.image ? [q.image] : []);
const pathsOf = (q: Queued): string[] => (q.imagePaths?.length ? [...q.imagePaths] : q.imagePath ? [q.imagePath] : []);
const bubble = (q: Queued): ChatMessage => ({
  id: q.id,
  role: "user",
  content: q.text,
  image_urls: blobsOf(q).map((b) => URL.createObjectURL(b)),
  queued: true,
});

// The Log conversation for one day, with the composer pinned above the tab bar.
export function LogChat({
  date,
  initial,
  mode: startMode = null,
  week = null,
  weekText = null,
  prefill = null,
}: {
  prefill?: string | null; // "Ate it, but…" from the plan board
  date: string;
  initial: ChatMessage[];
  mode?: PlanMode | null;
  week?: string | null; // the week a planning mode is about
  weekText?: string | null; // "Week of Nov 22"
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [mode, setMode] = useState<PlanMode | null>(startMode);
  const [saved, setSaved] = useState<string | null>(null);
  const [fight, setFight] = useState(false);
  // A photo picked from the + sheet (camera / receipt) arrives attached, ready to send.
  const [text, setText] = useState(() => peekPendingPhoto()?.note || prefill || "");
  const [photos, setPhotos] = useState<Photo[]>(() => {
    const p = peekPendingPhoto();
    return p ? p.files.slice(0, MAX_PHOTOS).map((file) => ({ file, preview: URL.createObjectURL(file) })) : [];
  });
  useEffect(() => clearPendingPhoto(), []);
  const [busy, setBusy] = useState<null | "upload" | "claude">(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<Retry | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  // Grow the box up to 4 lines.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 4 * 24 + 24)}px`;
  }, [text]);

  function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(e.target.files ?? [])];
    e.target.value = ""; // allow picking the same photo again
    if (!files.length) return;
    const imgs = files.filter((f) => f.type.startsWith("image/"));
    if (!imgs.length) return setError("That isn't a photo.");
    setError(null);
    setPhotos((cur) => {
      const next = [...cur, ...imgs.map((file) => ({ file, preview: URL.createObjectURL(file) }))];
      if (next.length > MAX_PHOTOS) setError(`Up to ${MAX_PHOTOS} photos per message; the first ${MAX_PHOTOS} are kept.`);
      return next.slice(0, MAX_PHOTOS);
    });
  }

  // Every message goes through the outbox: sent right away when online, kept on the phone when not,
  // and delivered in order when the connection is back. The id doubles as the server's clientId.
  const dateRef = useRef(date);
  const modeRef = useRef(mode);
  const flushing = useRef(false);
  const later = useRef<number | null>(null);
  const [online, setOnline] = useState(true);


  function showAnswer(q: Queued, j: { userMessage: ChatMessage; message: ChatMessage; saved?: string | null; game?: GameLine | null }) {
    if (q.date !== dateRef.current) return; // shows up when that day is opened
    setMessages((m) => {
      if (m.some((x) => x.id === j.message.id)) return m.filter((x) => x.id !== q.id);
      const local = m.find((x) => x.id === q.id)?.image_urls;
      const rest = m.filter((x) => x.id !== q.id);
      return [...rest, { ...j.userMessage, image_urls: local?.length ? local : j.userMessage.image_urls }, { ...j.message, game: j.game ?? null }];
    });
    // A plan, wrap or proposal ends the planning mode; a question keeps it going.
    if (q.mode !== "log" && j.saved && modeRef.current) {
      setSaved(j.saved);
      if (j.saved === "wrap") setFight(true);
      setMode(null);
    }
  }

  function showFailed(q: Queued, message: string, imagePaths: string[]) {
    if (q.date !== dateRef.current) return;
    setMessages((m) => m.map((x) => (x.id === q.id ? { ...x, queued: false, failed: true } : x)));
    setRetry({ text: q.text, imagePaths, previews: blobsOf(q).map((b) => URL.createObjectURL(b)) });
    setError(message);
  }

  /** Try to deliver one waiting message. "offline": stop for now; "busy": the server is still on it. */
  async function deliver(q: Queued): Promise<"offline" | "busy" | "done"> {
    // Upload the photos not uploaded yet (one at a time; each path is saved so a resend skips it).
    const blobs = blobsOf(q);
    const imagePaths = pathsOf(q);
    for (let i = imagePaths.length; i < blobs.length; i++) {
      const form = new FormData();
      form.append("file", new File([blobs[i]], "photo.jpg", { type: "image/jpeg" }));
      const up = await tryFetch("/api/upload", { method: "POST", body: form });
      if (up === "offline") return "offline";
      const uj = await up.json().catch(() => null);
      if (!up.ok || !uj?.path) {
        await dequeue(q.id);
        showFailed(q, uj?.error ?? "Couldn't upload the photo.", []);
        return "done";
      }
      imagePaths.push(uj.path as string);
      await update(q.id, { imagePaths: [...imagePaths], images: blobs, image: null, imagePath: null });
    }
    const res = await tryFetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: q.text, imagePaths, date: q.date, mode: q.mode, weekStart: q.weekStart, clientId: q.id }),
    });
    if (res === "offline") return "offline";
    if (res.status === 409) return "busy";
    const j = await res.json().catch(() => null);
    await dequeue(q.id);
    if (!res.ok || !j?.message) showFailed(q, j?.error ?? "Couldn't send.", imagePaths);
    else showAnswer(q, j);
    return "done";
  }

  async function flush() {
    if (flushing.current) return;
    flushing.current = true;
    try {
      for (const q of await queued()) {
        const r = await deliver(q);
        if (r === "offline") break;
        if (r === "busy") {
          if (later.current) window.clearTimeout(later.current);
          later.current = window.setTimeout(flush, 5000);
          break;
        }
      }
    } finally {
      flushing.current = false;
    }
  }
  const flushRef = useRef(flush);
  useEffect(() => {
    dateRef.current = date;
    modeRef.current = mode;
    flushRef.current = flush;
  });

  // Show this day's waiting messages, and send whatever waits when the phone is (back) online.
  useEffect(() => {
    queued().then((qs) => {
      setOnline(navigator.onLine);
      const mine = qs.filter((q) => q.date === date);
      if (mine.length) setMessages((m) => [...m, ...mine.filter((q) => !m.some((x) => x.id === q.id)).map(bubble)]);
      void flushRef.current();
    });
    const on = () => {
      setOnline(true);
      void flushRef.current();
    };
    const off = () => setOnline(false);
    const vis = () => document.visibilityState === "visible" && void flushRef.current();
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    document.addEventListener("visibilitychange", vis);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      document.removeEventListener("visibilitychange", vis);
      if (later.current) window.clearTimeout(later.current);
    };
  }, [date]);

  async function send(body: string, again?: Retry) {
    const t = body.trim();
    const pics = again ? [] : photos;
    if ((!t && !pics.length && !again?.imagePaths.length) || busy) return;
    setError(null);
    setRetry(null);

    const q: Queued = {
      id: crypto.randomUUID(),
      text: t,
      date,
      mode: mode ?? "log",
      weekStart: mode ? week : null,
      image: null,
      imagePath: null,
      images: [],
      imagePaths: again?.imagePaths ?? [],
      createdAt: Date.now(),
    };
    for (const pic of pics) {
      const small = await resizeImage(pic.file).catch(() => null);
      if (!small) return setError("Couldn't read one of the photos. Try another one.");
      q.images!.push(small);
    }
    const previews = again?.previews ?? pics.map((p) => p.preview);
    setMessages((m) => [...m, { id: q.id, role: "user", content: t, image_urls: previews }]);
    setText("");
    setPhotos([]);
    await enqueue(q);

    setBusy(pics.length ? "upload" : "claude");
    const r = await deliver(q);
    setBusy(null);
    if (r === "offline") {
      setOnline(false);
      setMessages((m) => m.map((x) => (x.id === q.id ? { ...x, queued: true } : x)));
    } else if (r === "busy") {
      later.current = window.setTimeout(flush, 5000);
    }
  }

  return (
    <>
      <div className="flex flex-col gap-3 pb-32">
        {mode && messages.length === 0 && !busy ? (
          // A fresh planning screen: say what happens and start it with one tap.
          <div className="card card-active flex flex-col gap-3 p-4">
            <div>
              <h2 className="text-lg font-semibold">{START[mode].title(weekText)}</h2>
              <p className="text-sm text-muted">{START[mode].text}</p>
            </div>
            {photos.length ? (
              <p className="text-sm">Photo added below. Add busy days or meals out in the note if you like, then tap Send.</p>
            ) : (
              <>
                {mode === "start_week" && (
                  <button type="button" onClick={() => fileRef.current?.click()} className="btn-primary">
                    Add fridge or pantry photo
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => send(START[mode].go)}
                  className={mode === "start_week" ? "btn-secondary" : "btn-primary"}
                >
                  {START[mode].button}
                </button>
              </>
            )}
            <Link href="/plan" onClick={() => setMode(null)} className="self-start text-sm text-muted">
              Cancel
            </Link>
          </div>
        ) : mode ? (
          <div className="card flex items-start gap-2 border-xp px-3 py-2">
            <span className="min-w-0 flex-1 text-sm">
              <strong>{MODE_LABEL[mode]}</strong>
              {mode !== "blueprint" && weekText ? ` · ${weekText}` : ""}
              <span className="block text-muted">{MODE_HINT[mode]}</span>
            </span>
            <Link href="/log" onClick={() => setMode(null)} className="min-h-11 min-w-11 text-center leading-[2.75rem] text-muted" aria-label="Leave planning">
              ✕
            </Link>
          </div>
        ) : null}
        {!mode && messages.length === 0 && !busy && (
          <p className="text-muted">Type what you ate, lifted or weigh. Or send a photo of a receipt or a meal.</p>
        )}
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className={`flex flex-col items-end gap-1 ${m.failed || m.queued ? "opacity-60" : ""}`}>
              {(() => {
                const urls = (m.image_urls?.length ? m.image_urls : m.image_url ? [m.image_url] : []).filter((u): u is string => !!u);
                if (urls.length)
                  return (
                    <div className={`flex max-w-[85%] flex-wrap justify-end gap-1.5 ${urls.length > 1 ? "" : ""}`}>
                      {urls.map((u, k) => (
                        // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived private link or local preview
                        <img key={k} src={u} alt={`Photo ${k + 1} you sent`} className={`rounded-2xl object-cover ${urls.length > 1 ? "h-28 w-24" : "max-h-56 max-w-full"}`} />
                      ))}
                    </div>
                  );
                return m.image_path ? <span className="rounded-2xl bg-surface px-3 py-2 text-sm text-muted">Photo (photos are kept 90 days)</span> : null;
              })()}
              {m.content && (
                <p className="max-w-[85%] whitespace-pre-wrap rounded-[20px] rounded-br-md bg-accent px-4 py-2.5 text-[var(--accent-fg)]">
                  {m.content}
                </p>
              )}
              {m.queued && <span className="px-1 text-xs text-muted">Waiting for a connection · sends by itself</span>}
            </div>
          ) : (
            <div key={m.id} className="flex flex-col gap-1">
              <div className="card max-w-full rounded-bl-md px-4 py-3">
                <Markdown>{m.content}</Markdown>
              </div>
              {m.game && <XpLine game={m.game} />}
              {!!m.entry_ids?.length && (
                <Link href={`/today?date=${date}`} className="self-start px-1 text-sm text-link">
                  Edit {m.entry_ids.length === 1 ? "row" : `${m.entry_ids.length} rows`}
                </Link>
              )}
            </div>
          ),
        )}
        {fight && week && <BossFight week={week} onClose={() => setFight(false)} />}
        {saved && (
          <Link href={week ? `/plan?week=${week}` : "/plan"} className="btn-primary flex items-center justify-center">
            {SAVED_LINK[saved] ?? "Saved"} · Open Plan ›
          </Link>
        )}
        {busy && (
          <div className="flex items-center gap-2 self-start rounded-2xl bg-surface px-4 py-3" aria-label="Working">
            {busy === "upload" ? (
              <span className="text-sm text-muted">Uploading photos…</span>
            ) : (
              [0, 150, 300].map((d) => (
                <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted" style={{ animationDelay: `${d}ms` }} />
              ))
            )}
          </div>
        )}
        {error && (
          <div role="alert" className="flex items-center justify-between gap-2 text-sm text-danger">
            <span>{error}</span>
            {retry && (
              <button
                type="button"
                className="min-h-11 px-2 text-link"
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
        style={{ bottom: "calc(4rem + env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto flex max-w-[640px] flex-col gap-2 px-4 pt-2 pb-7">
          {!online && (
            <p role="status" className="text-sm">
              <strong>Offline.</strong> <span className="text-muted">Messages wait on this phone and send by themselves when you&apos;re back online.</span>
            </p>
          )}
          {photos.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="flex gap-2 overflow-x-auto pb-1">
                {photos.map((p, k) => (
                  <div key={p.preview} className="relative shrink-0">
                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview */}
                    <img src={p.preview} alt={k ? `Photo ${k + 1} to send` : "Photo to send"} className="h-16 w-14 rounded-lg object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((ps) => ps.filter((x) => x.preview !== p.preview))}
                      className="absolute -top-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-xs text-background"
                      aria-label={`Remove photo ${k + 1}`}
                    >
                      ✕
                    </button>
                  </div>
                ))}
                {photos.length < MAX_PHOTOS && (
                  <button type="button" onClick={() => fileRef.current?.click()} className="flex h-16 w-14 shrink-0 items-center justify-center rounded-lg border-2 border-dashed border-line text-xl text-muted" aria-label="Add another photo">
                    +
                  </button>
                )}
              </div>
              <span className="text-sm text-muted">
                {photos.length > 1 ? `${photos.length} photos, sent as one message. ` : ""}Add a note (optional), e.g. &quot;yesterday&quot;
              </span>
            </div>
          )}
          <div className="flex items-end gap-2">
            <input ref={fileRef} type="file" accept="image/*" multiple onChange={pick} className="hidden" aria-hidden tabIndex={-1} />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={!!busy}
              aria-label="Add a photo"
              className="flex min-h-12 min-w-12 items-center justify-center rounded-xl border border-line bg-card text-muted"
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
              placeholder={photos.length ? "Note…" : mode ? "Type here, or say go" : "2 eggs, toast, banana…"}
              aria-label="Message"
              className="field min-w-0 flex-1 resize-none py-3 leading-6"
            />
            <button type="submit" disabled={!!busy || (!text.trim() && !photos.length)} className="btn-primary min-w-16">
              Send
            </button>
          </div>
        </div>
      </form>
    </>
  );
}
