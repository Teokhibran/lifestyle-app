import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { MODEL, SPEND_CAP_USD, anthropic } from "@/lib/claude/client";
import { stepsPrompt } from "@/lib/claude/prompts/steps";
import { isIsoDate, todayIn, weekStart } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { loadPlan } from "@/lib/server/planning";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { claudeErrorMessage, logError } from "@/lib/server/errors";
import { householdMonthSpend } from "@/lib/server/usage";

export const maxDuration = 60;

const body = z.object({ index: z.number().int().min(0).max(10) }).strict();

// POST /api/plan/:weekStart/steps { index } → full method for one recipe, asked once and stored on the plan.
export const POST = handle(async (req: Request, ctx: RouteContext<"/api/plan/[weekStart]/steps">) => {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  const start = weekStart(raw);
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, "Bad body");
  const { supabase, userId } = await requireSession();
  const plan = await loadPlan(supabase, userId, start);
  const recipe = plan?.cooking?.[parsed.data.index];
  if (!plan || !recipe) throw new HttpError(404, "No such recipe");
  if (recipe.steps_md) return Response.json({ steps_md: recipe.steps_md });

  const { settings } = await getSettings(supabase);
  const today = todayIn(settings.timezone);
  if (SPEND_CAP_USD > 0 && (await householdMonthSpend(supabase, today.slice(0, 7))).spent >= SPEND_CAP_USD)
    throw new HttpError(429, `This month's Claude budget ($${SPEND_CAP_USD.toFixed(2)}) is used up.`);

  const { data: notes } = await supabase
    .from("blueprint_sections")
    .select("title, body_md")
    .eq("user_id", userId)
    .in("key", ["cooking", "rules"]);
  const p = stepsPrompt(recipe, (notes ?? []).map((n) => `## ${n.title}\n${n.body_md}`).join("\n\n"));

  let res;
  try {
    res = await anthropic().messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low" },
      system: p.system,
      messages: [{ role: "user", content: p.user }],
    });
  } catch (e) {
    console.error("steps failed", e);
    const shown = claudeErrorMessage(e, "Couldn't get the steps. Try again.");
    await logError(supabase, userId, "steps", e, shown);
    throw new HttpError(502, shown);
  }
  const steps = res.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
  if (!steps) {
    await logError(supabase, userId, "steps", new Error(`empty reply, stop_reason ${res.stop_reason}`), "Couldn't get the steps. Try again.");
    throw new HttpError(502, "Couldn't get the steps. Try again.");
  }

  const cooking = plan.cooking.map((c, i) => (i === parsed.data.index ? { ...c, steps_md: steps } : c));
  const up = await supabase.from("plans").update({ cooking }).eq("id", plan.id);
  if (up.error) throw new HttpError(400, up.error.message);

  // Count the tokens toward Usage and the cap, like any Claude reply.
  await supabase.from("messages").insert({
    user_id: userId,
    week_start: weekStart(today),
    date: today,
    role: "assistant",
    mode: "start_week",
    content: `**Steps: ${recipe.name}**\n\n${steps}`,
    model: res.model,
    tokens_in: res.usage.input_tokens,
    tokens_out: res.usage.output_tokens,
    tokens_cache_read: res.usage.cache_read_input_tokens ?? 0,
    tokens_cache_write: res.usage.cache_creation_input_tokens ?? 0,
  });
  return Response.json({ steps_md: steps });
});
