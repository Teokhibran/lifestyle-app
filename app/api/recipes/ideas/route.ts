import { z } from "zod";
import { ideasPrompt } from "@/lib/claude/prompts/recipe";
import { isIsoDate, todayIn } from "@/lib/dates";
import { CapReached, recipeCall } from "@/lib/recipes/claude";
import { tidyDraft, type DraftIn } from "@/lib/recipes/draft";
import type { PerServing } from "@/lib/recipes/types";
import { getDay, getSettings } from "@/lib/server/data";
import { claudeErrorMessage, logError } from "@/lib/server/errors";
import { HttpError, handle, requireSession } from "@/lib/server/session";

export const maxDuration = 60;
const body = z.object({ text: z.string().trim().min(2).max(500), date: z.string().refine(isIsoDate).optional() }).strict();

// POST /api/recipes/ideas { text } → 3 drafts from Haiku (nothing saved until one is kept).
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Say what you'd like (e.g. cheap high-protein breakfast, no eggs, 5 min).");
  const { settings, household } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  const [day, rules, recipes, leftovers] = await Promise.all([
    getDay(supabase, userId, p.data.date ?? today),
    supabase.from("blueprint_sections").select("body_md").eq("user_id", userId).eq("key", "rules").maybeSingle(),
    supabase.from("recipes").select("title, times_cooked").eq("archived", false).order("times_cooked", { ascending: false }).limit(30),
    supabase.from("leftovers").select("label").gt("portions_left", 0),
  ]);
  const gap = `${Math.max(0, Math.round((settings.kcal ?? 0) - (day.totals.kcal ?? 0)))} kcal and ${Math.max(0, Math.round((settings.protein_g ?? 0) - (day.totals.protein_g ?? 0)))} g protein left today`;
  const budget = household.weekly_budget ? `about $${(household.weekly_budget / 42).toFixed(2)} (household $${household.weekly_budget}/week for two)` : "cheap";
  try {
    const res = await recipeCall<{ drafts: Array<DraftIn & { per_serving?: PerServing }> }>({
      db: supabase,
      userId,
      today,
      tool: "recipe_ideas",
      system: ideasPrompt({
        request: p.data.text,
        rules: (rules.data?.body_md ?? "").slice(0, 2000),
        gap,
        budget,
        pantry: (leftovers.data ?? []).map((l) => l.label),
        avoid: (recipes.data ?? []).map((r) => r.title),
      }),
      content: p.data.text,
      label: `Recipe ideas: ${p.data.text.slice(0, 80)}`,
      maxTokens: 8000,
    });
    const drafts = (res.input.drafts ?? []).slice(0, 3).map((d) => ({
      ...tidyDraft(d),
      per_serving: { ...(d.per_serving ?? {}), currency: settings.currency },
      source_type: "claude" as const,
      source_url: null,
      photo_url: null,
      changes: ["Written by Claude; numbers are estimates."],
      numbers_pending: false,
    }));
    return Response.json({ drafts });
  } catch (e) {
    const shown = e instanceof CapReached ? e.message : claudeErrorMessage(e, "Couldn't get ideas. Try again.");
    await logError(supabase, userId, "recipes/ideas", e, shown);
    throw new HttpError(e instanceof CapReached ? 429 : 502, shown);
  }
});
