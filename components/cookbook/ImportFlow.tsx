"use client";

import { Camera, Clapperboard, ClipboardPaste, Link2, PenLine, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DraftPreview } from "./DraftPreview";
import { resizeImage } from "@/lib/image";
import type { PersonRules } from "@/lib/recipes/rules";
import type { RecipeDraft } from "@/lib/recipes/types";
import { parseIngredientLine } from "@/lib/recipes/units";

type Via = "link" | "video" | "photo" | "ideas" | "manual";
type Stage = { kind: "choose" } | { kind: "working"; step: string } | { kind: "preview"; drafts: RecipeDraft[] } | { kind: "error"; text: string; media?: boolean };

const STEPS = ["queued", "fetching", "extracting", "adapting", "done"];

async function upload(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append("file", new File([blob], "photo.jpg", { type: "image/jpeg" }));
  form.append("folder", "recipes");
  const r = await fetch("/api/upload", { method: "POST", body: form });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j?.path) throw new Error(j?.error ?? "Couldn't upload.");
  return j.path;
}

/** Up to 8 evenly spaced frames from a video, ≤ 768 px JPEG (docs/11). */
async function frames(file: File, count = 8): Promise<Blob[]> {
  const url = URL.createObjectURL(file);
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  await new Promise<void>((res, rej) => {
    v.onloadedmetadata = () => res();
    v.onerror = () => rej(new Error("Couldn't open the video."));
  });
  const scale = Math.min(1, 768 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(v.videoWidth * scale);
  c.height = Math.round(v.videoHeight * scale);
  const out: Blob[] = [];
  for (let i = 0; i < count; i++) {
    v.currentTime = (v.duration * (i + 0.5)) / count;
    await new Promise<void>((res) => (v.onseeked = () => res()));
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    out.push(await new Promise<Blob>((res) => c.toBlob((b) => res(b!), "image/jpeg", 0.8)));
  }
  URL.revokeObjectURL(url);
  return out;
}

export function ImportFlow({ via: startVia, initialUrl, rules, currency }: { via: Via | null; initialUrl: string | null; rules: PersonRules; currency: string }) {
  const router = useRouter();
  const [via, setVia] = useState<Via | null>(startVia ?? (initialUrl ? "link" : null));
  const [url, setUrl] = useState(initialUrl ?? "");
  const [idea, setIdea] = useState("");
  const [manual, setManual] = useState({ title: "", servings: "4", ingredients: "", steps: "", kcal: "", protein: "", cost: "" });
  const [stage, setStage] = useState<Stage>({ kind: "choose" });
  const videoRef = useRef<HTMLInputElement>(null);
  const photoRef = useRef<HTMLInputElement>(null);
  const started = useRef(false);

  async function runImport(body: Record<string, unknown>) {
    setStage({ kind: "working", step: "Starting" });
    try {
      const c = await fetch("/api/recipes/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const cj = await c.json().catch(() => null);
      if (!c.ok) throw new Error(cj?.error ?? "Couldn't start.");
      const id = cj.importId as string;
      const poll = window.setInterval(async () => {
        const g = await fetch(`/api/recipes/import/${id}`).then((r) => r.json()).catch(() => null);
        if (g?.stepText) setStage((s) => (s.kind === "working" ? { kind: "working", step: `${g.stepText} (${Math.max(1, STEPS.indexOf(g.status))} of 4)` } : s));
      }, 1500);
      const r = await fetch(`/api/recipes/import/${id}`, { method: "POST" });
      window.clearInterval(poll);
      const j = await r.json().catch(() => null);
      if (j?.status === "done") setStage({ kind: "preview", drafts: [j.draft] });
      else setStage({ kind: "error", text: j?.error ?? "Couldn't read that recipe.", media: j?.status === "needs_media" });
    } catch (e) {
      setStage({ kind: "error", text: e instanceof Error ? e.message : "Something went wrong." });
    }
  }

  // Opened from the Share sheet Shortcut with a link: start right away.
  useEffect(() => {
    if (initialUrl && !started.current) {
      started.current = true;
      void runImport({ url: initialUrl });
    }
  }, [initialUrl]);

  async function onFiles(files: FileList | null, kind: "photo" | "video") {
    if (!files?.length) return;
    setStage({ kind: "working", step: kind === "video" ? "Picking frames from the video" : "Uploading photos" });
    try {
      const blobs = kind === "video" ? await frames(files[0]) : await Promise.all([...files].slice(0, 8).map((f) => resizeImage(f)));
      const paths = [];
      for (const b of blobs) paths.push(await upload(b));
      await runImport({ imagePaths: paths, kind });
    } catch (e) {
      setStage({ kind: "error", text: e instanceof Error ? e.message : "Couldn't read the files." });
    }
  }

  async function ideas() {
    setStage({ kind: "working", step: "Claude is writing 3 ideas" });
    const r = await fetch("/api/recipes/ideas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: idea }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok && j?.drafts?.length) setStage({ kind: "preview", drafts: j.drafts });
    else setStage({ kind: "error", text: j?.error ?? "Couldn't get ideas." });
  }

  function manualDraft() {
    const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));
    const d: RecipeDraft = {
      title: manual.title.trim() || "My recipe",
      servings: Math.max(1, num(manual.servings) ?? 1),
      prep_min: null,
      cook_min: null,
      tags: [],
      ingredients: manual.ingredients.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => parseIngredientLine(l)),
      steps: manual.steps.split("\n").map((l) => l.trim()).filter(Boolean).map((t, i) => ({ n: i + 1, text: t, timer_sec: null })),
      per_serving: { kcal: num(manual.kcal), protein_g: num(manual.protein), cost: num(manual.cost), currency },
      source_type: "manual",
      source_url: null,
      photo_url: null,
      changes: [],
      numbers_pending: false,
    };
    setStage({ kind: "preview", drafts: [d] });
  }

  if (stage.kind === "working")
    return (
      <div className="card card-busy flex flex-col gap-2 p-4" role="status" aria-live="polite">
        <span className="font-black">Reading recipe…</span>
        <div className="h-3.5 overflow-hidden rounded-full bg-[#DDD6FE]">
          <div className="h-full w-2/3 animate-pulse rounded-full bg-accent" />
        </div>
        <span className="text-[13px] text-muted">{stage.step}</span>
      </div>
    );
  if (stage.kind === "preview")
    return (
      <div className="flex flex-col gap-4">
        {stage.drafts.map((d, i) => (
          <DraftPreview
            key={i}
            draft={d}
            rules={rules}
            label={stage.drafts.length > 1 ? `Idea ${i + 1}` : undefined}
            onSaved={(id) => router.push(`/cookbook/${id}`)}
          />
        ))}
        <button type="button" className="btn-secondary" onClick={() => setStage({ kind: "choose" })}>
          Start over
        </button>
      </div>
    );

  const option = (v: Via, label: string, sub: string, Icon: typeof Link2, tint: string, ink: string) => (
    <button type="button" aria-pressed={via === v} onClick={() => setVia(v)} className={`card press flex min-h-16 items-center gap-3 px-3 text-left ${via === v ? "card-active" : ""}`}>
      <span className={`tile ${tint}`}>
        <Icon className={`h-6 w-6 ${ink}`} strokeWidth={2.5} aria-hidden />
      </span>
      <span className="flex flex-col">
        <span className="font-black">{label}</span>
        <span className="text-[13px] text-muted">{sub}</span>
      </span>
    </button>
  );

  return (
    <div className="flex flex-col gap-3">
      {stage.kind === "error" && (
        <div role="alert" className={`card p-4 text-sm ${stage.media ? "card-boss" : ""}`}>
          {stage.text}
        </div>
      )}
      <div className="grid grid-cols-1 gap-2">
        {option("link", "Paste link", "Recipe sites, YouTube, TikTok, Instagram", Link2, "bg-accent-tint", "text-link")}
        {via === "link" && (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (url.trim()) void runImport({ url: url.trim() });
            }}
          >
            <div className="flex gap-2">
              <input value={url} onChange={(e) => setUrl(e.target.value)} type="url" inputMode="url" placeholder="https://…" aria-label="Recipe link" className="field min-w-0 flex-1" />
              <button
                type="button"
                aria-label="Paste from clipboard"
                className="btn-secondary px-3"
                onClick={async () => {
                  const t = await navigator.clipboard?.readText().catch(() => "");
                  const m = t?.match(/https?:\/\/\S+/);
                  if (m) setUrl(m[0]);
                }}
              >
                <ClipboardPaste className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <button type="submit" className="btn-primary" disabled={!url.trim()}>
              Read recipe
            </button>
          </form>
        )}
        {option("video", "Video", "A screen recording or saved reel", Clapperboard, "bg-train-tint", "text-train-ink")}
        {via === "video" && (
          <button type="button" className="btn-primary" onClick={() => videoRef.current?.click()}>
            Pick a video
          </button>
        )}
        {option("photo", "Photo", "Cookbook page or screenshots (up to 8)", Camera, "bg-water-tint", "text-water-ink")}
        {via === "photo" && (
          <button type="button" className="btn-primary" onClick={() => photoRef.current?.click()}>
            Pick photos
          </button>
        )}
        {option("ideas", "Ask Claude", "3 new ideas that fit your rules", Sparkles, "bg-gold-tint", "text-gold-ink")}
        {via === "ideas" && (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (idea.trim().length > 1) void ideas();
            }}
          >
            <input value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="cheap high-protein breakfast, no eggs, 5 min" aria-label="What would you like?" className="field" />
            <button type="submit" className="btn-primary" disabled={idea.trim().length < 2}>
              Get 3 ideas
            </button>
          </form>
        )}
        {option("manual", "Manual", "Type it in", PenLine, "bg-protein-tint", "text-protein-ink")}
        {via === "manual" && (
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              manualDraft();
            }}
          >
            <input value={manual.title} onChange={(e) => setManual({ ...manual, title: e.target.value })} placeholder="Title" aria-label="Title" className="field" required />
            <label className="flex items-center gap-2 text-sm">
              Servings
              <input value={manual.servings} onChange={(e) => setManual({ ...manual, servings: e.target.value })} inputMode="decimal" aria-label="Servings" className="field w-24" />
            </label>
            <textarea value={manual.ingredients} onChange={(e) => setManual({ ...manual, ingredients: e.target.value })} rows={5} placeholder={"Ingredients, one per line\n800 g chicken breast\n1 can kidney beans"} aria-label="Ingredients" className="field py-3" />
            <textarea value={manual.steps} onChange={(e) => setManual({ ...manual, steps: e.target.value })} rows={4} placeholder="Steps, one per line" aria-label="Steps" className="field py-3" />
            <div className="grid grid-cols-3 gap-2">
              <input value={manual.kcal} onChange={(e) => setManual({ ...manual, kcal: e.target.value })} inputMode="decimal" placeholder="kcal/serv" aria-label="kcal per serving" className="field" />
              <input value={manual.protein} onChange={(e) => setManual({ ...manual, protein: e.target.value })} inputMode="decimal" placeholder="protein g" aria-label="protein per serving" className="field" />
              <input value={manual.cost} onChange={(e) => setManual({ ...manual, cost: e.target.value })} inputMode="decimal" placeholder="cost" aria-label="cost per serving" className="field" />
            </div>
            <button type="submit" className="btn-primary">
              Preview
            </button>
          </form>
        )}
      </div>
      <input ref={videoRef} type="file" accept="video/*" className="hidden" aria-hidden tabIndex={-1} onChange={(e) => onFiles(e.target.files, "video")} />
      <input ref={photoRef} type="file" accept="image/*" multiple className="hidden" aria-hidden tabIndex={-1} onChange={(e) => onFiles(e.target.files, "photo")} />
    </div>
  );
}
