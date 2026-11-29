// Which kind of link it is (docs/11 import table). Pure.
import type { SourceType } from "./types";

export function sourceOf(url: string): SourceType {
  let h = "";
  try {
    h = new URL(url).hostname.replace(/^www\.|^m\./, "");
  } catch {
    return "link";
  }
  if (h === "youtu.be" || h.endsWith("youtube.com")) return "youtube";
  if (h.endsWith("tiktok.com")) return "tiktok";
  if (h.endsWith("instagram.com")) return "instagram";
  return "link";
}

export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") return u.pathname.slice(1).split("/")[0] || null;
    if (u.searchParams.get("v")) return u.searchParams.get("v");
    const m = u.pathname.match(/\/(shorts|embed|live)\/([\w-]{6,})/);
    return m ? m[2] : null;
  } catch {
    return null;
  }
}

/** A caption looks like it has a recipe when several lines start with an amount or a bullet. */
export function hasIngredientLines(text: string): boolean {
  const lines = text.split(/\n|•|·/).map((l) => l.trim());
  const amounts = lines.filter((l) => /^[-*–]?\s*(\d|½|¼|¾|⅓)/.test(l) && /\b(g|kg|oz|lb|cups?|tbsp|tsp|ml|cloves?|eggs?|cans?|scoops?|slices?)\b/i.test(l));
  return amounts.length >= 3;
}
