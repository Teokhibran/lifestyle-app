// Recipe import pipeline (docs/04 v2, docs/11): fetch → structured data or one Haiku read → grams →
// nutrition (saved foods, then one Haiku batch) → draft for the preview. Progress goes to recipe_imports.
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { extractPrompt, nutritionPrompt } from "@/lib/claude/prompts/recipe";
import type { Session } from "@/lib/server/session";
import { CapReached, recipeCall } from "./claude";
import { tidyDraft, type DraftIn } from "./draft";
import { findRecipe, htmlToText, metaContent } from "./jsonld";
import { mismatch, perServing, type FoodLite, type Per100 } from "./nutrition";
import { hasIngredientLines, sourceOf, youtubeId } from "./sources";
import type { RecipeDraft, SourceType } from "./types";

const UA = "Mozilla/5.0 (compatible; RecipeReader/1.0)";
const MAX = 8000;

export type ImportInput = { url?: string | null; imagePaths?: string[] | null; text?: string | null; kind?: "photo" | "video" | null };
type Db = Session["supabase"];

export class NeedsMedia extends Error {}

async function fetchText(url: string, accept = "text/html"): Promise<string> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10_000);
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, accept }, signal: ctl.signal, redirect: "follow" });
    if (!r.ok) throw new Error(`The page answered ${r.status}.`);
    return (await r.text()).slice(0, 2_000_000);
  } finally {
    clearTimeout(t);
  }
}

async function youtube(url: string): Promise<{ title: string | null; image: string | null; material: string }> {
  const id = youtubeId(url);
  const [o, page, transcript] = await Promise.all([
    fetchText(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, "application/json").then((t) => JSON.parse(t)).catch(() => null),
    fetchText(url).catch(() => ""),
    id
      ? import("youtube-transcript")
          .then((m) => m.YoutubeTranscript.fetchTranscript(id))
          .then((parts: Array<{ text: string }>) => parts.map((p) => p.text).join(" "))
          .catch(() => "")
      : Promise.resolve(""),
  ]);
  const desc = page.match(/"shortDescription":"((?:[^"\\]|\\.)*)"/)?.[1];
  const description = desc ? JSON.parse(`"${desc}"`) : (metaContent(page, "og:description") ?? "");
  const title = o?.title ?? metaContent(page, "og:title");
  return { title, image: o?.thumbnail_url ?? (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null), material: `Title: ${title ?? ""}\nDescription:\n${description}\n\nTranscript:\n${transcript}`.slice(0, MAX) };
}

async function social(url: string, kind: "tiktok" | "instagram"): Promise<{ title: string | null; image: string | null; material: string }> {
  let caption = "";
  let image: string | null = null;
  if (kind === "tiktok") {
    const o = await fetchText(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, "application/json").then((t) => JSON.parse(t)).catch(() => null);
    caption = o?.title ?? "";
    image = o?.thumbnail_url ?? null;
  }
  if (!caption) {
    const page = await fetchText(url).catch(() => "");
    caption = metaContent(page, "og:description") ?? metaContent(page, "description") ?? "";
    image ??= metaContent(page, "og:image");
  }
  if (!hasIngredientLines(caption)) throw new NeedsMedia("The caption has no ingredient list.");
  return { title: null, image, material: `Caption:\n${caption}`.slice(0, MAX) };
}

function fromStructured(r: NonNullable<ReturnType<typeof findRecipe>>): DraftIn {
  return { title: r.title, servings: r.servings ?? 4, prep_min: r.prep_min, cook_min: r.cook_min, tags: r.tags, ingredients: r.ingredients, steps: r.steps };
}

/** Runs one import. Throws CapReached / NeedsMedia / Error; progress is written to the import row. */
export async function runImport(o: { db: Db; userId: string; today: string; importId: string; input: ImportInput; currency: string }): Promise<RecipeDraft> {
  const { db, userId, today, importId, input } = o;
  const step = (status: string, step_text: string) => db.from("recipe_imports").update({ status, step_text }).eq("id", importId);
  const changes: string[] = [];
  let cost = 0;
  const source: SourceType = input.kind === "video" ? "video" : input.imagePaths?.length ? "photo" : input.url ? sourceOf(input.url) : "claude";
  let title: string | null = null;
  let image: string | null = null;
  let draft: DraftIn | null = null;
  let stated: RecipeDraft["stated"] = null;
  let material = "";
  const images: Anthropic.ImageBlockParam[] = [];

  await step("fetching", input.url ? "Fetching the page" : "Reading your photos");
  if (input.url) {
    if (source === "youtube") ({ title, image, material } = await youtube(input.url));
    else if (source === "tiktok" || source === "instagram") ({ title, image, material } = await social(input.url, source));
    else {
      const html = await fetchText(input.url);
      const r = findRecipe(html);
      title = metaContent(html, "og:title");
      image = metaContent(html, "og:image");
      if (r && r.ingredients.length) {
        draft = fromStructured(r);
        stated = r.stated;
        image = r.image ?? image;
        changes.push("Read from the page's recipe data (no Claude needed for the recipe).");
      } else material = htmlToText(html, MAX);
    }
  } else if (input.imagePaths?.length) {
    for (const p of input.imagePaths.slice(0, 8)) {
      const { data, error } = await db.storage.from("recipes").download(p);
      if (error || !data) continue;
      images.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: Buffer.from(await data.arrayBuffer()).toString("base64") } });
    }
    if (!images.length) throw new Error("Couldn't read the photos.");
  } else if (input.text) material = input.text.slice(0, MAX);

  if (!draft) {
    await step("extracting", "Claude is reading the recipe");
    const res = await recipeCall<DraftIn>({
      db,
      userId,
      today,
      tool: "save_recipe_draft",
      system: extractPrompt({ sourceKind: source === "link" ? "web page" : source, url: input.url ?? null, title }),
      content: [...images, { type: "text", text: material || "(recipe in the images)" }],
      label: `Recipe import (${source})${title ? `: ${title}` : ""}`,
    });
    cost += res.cost ?? 0;
    draft = res.input;
    if (!draft.ingredients?.length) {
      if (source === "tiktok" || source === "instagram" || source === "youtube") throw new NeedsMedia("No ingredient list found.");
      throw new Error("No recipe found there. Try a photo of the recipe, or add it by hand.");
    }
    changes.push(source === "youtube" ? "Read by Claude from the video's description and transcript." : images.length ? "Read by Claude from your photos." : "Read by Claude from the page text.");
    if (draft.notes) changes.push(draft.notes);
  }

  await step("adapting", "Converting to grams and adding up nutrition");
  draft = tidyDraft(draft);
  const approx = draft.ingredients.filter((i) => i.approx && i.grams != null).map((i) => i.name);
  if (approx.length) changes.push(`Amounts estimated in grams (approx): ${approx.slice(0, 6).join(", ")}${approx.length > 6 ? "…" : ""}.`);

  const { data: foods } = await db.from("foods").select("id, name, aliases, serving, cost, kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sat_fat_g, sodium_mg").eq("user_id", userId);
  let calc = perServing(draft.ingredients, draft.servings, (foods ?? []) as FoodLite[], [], o.currency);
  let pending = false;
  if (calc.unknown.filter((n) => draft!.ingredients.find((i) => i.name === n)?.grams != null).length) {
    try {
      const res = await recipeCall<{ items: Per100[] }>({
        db,
        userId,
        today,
        tool: "ingredient_nutrition",
        system: nutritionPrompt(),
        content: calc.unknown.join("\n"),
        label: `Recipe nutrition: ${draft.title}`,
        maxTokens: 3000,
      });
      cost += res.cost ?? 0;
      calc = perServing(draft.ingredients, draft.servings, (foods ?? []) as FoodLite[], res.input.items ?? [], o.currency);
    } catch (e) {
      if (!(e instanceof CapReached)) throw e;
      pending = true;
      changes.push(`Nutrition for ${calc.unknown.length} ingredients waits until Claude is back (${e.until}).`);
    }
  }
  const matched = draft.ingredients.length - calc.unknown.length;
  if (matched && !pending) changes.push(`Nutrition from your saved foods where they match, the rest estimated per 100 g.`);
  if (stated?.kcal && mismatch(stated.kcal, calc.per.kcal))
    changes.push(`The source says ${Math.round(stated.kcal)} kcal per serving; the ingredients add up to ${Math.round(calc.per.kcal ?? 0)}. Check portions.`);

  await db.from("recipe_imports").update({ cost_usd: cost || null }).eq("id", importId);
  return {
    title: draft.title || title || "Recipe",
    servings: draft.servings,
    prep_min: draft.prep_min ?? null,
    cook_min: draft.cook_min ?? null,
    tags: draft.tags ?? [],
    ingredients: draft.ingredients,
    steps: draft.steps,
    per_serving: calc.per,
    source_type: source,
    source_url: input.url ?? null,
    photo_url: image,
    photo_path: input.imagePaths?.[0] ?? null,
    changes,
    numbers_pending: pending,
    stated,
  };
}
