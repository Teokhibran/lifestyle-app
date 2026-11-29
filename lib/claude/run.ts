// One Log message: build the prompt, call Claude with tools, run the tool calls, loop until done (docs/04).
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Session } from "@/lib/server/session";
import { MODEL, anthropic, type Usage } from "./client";
import { loadContext } from "./context";
import { executeTool, type ToolRun } from "./handlers";
import { blueprintBlock, startWeekBlock, wrapBlock } from "./prompts/modes";
import { buildSystem } from "./prompts/system";
import { toolsFor, type ChatMode } from "./tools";
import { addDays } from "@/lib/dates";
import { loadPlan, loadSummaries, recentWeeks, wrapContext, type WrapContext } from "@/lib/server/planning";
import { wrapTargets } from "@/lib/server/training";
import type { ChatContext } from "./context";

type Db = Session["supabase"];
type Msg = Anthropic.Beta.BetaMessageParam;

const MAX_STEPS = 8;

export type ChatResult = {
  reply: string;
  entryIds: string[];
  workoutId: string | null;
  pending: boolean; // true when Claude asked a question
  saved: "plan" | "wrap" | "proposal" | null; // planning modes: what got saved
  usage: Usage;
  model: string;
};

export async function runChat(opts: {
  db: Db;
  userId: string;
  text: string;
  date: string;
  messageId: string | null;
  /** a photo already downloaded from Storage */
  images?: Array<{ data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }>;
  mode?: ChatMode;
  /** the week a planning mode is about (Sunday) */
  modeWeek?: string;
}): Promise<ChatResult> {
  const { db, userId, text, date, messageId } = opts;
  const images = opts.images ?? [];
  const mode = opts.mode ?? "log";
  const ctx = await loadContext(db, userId, date, messageId);
  const base = buildSystem(ctx);
  const modeWeek = opts.modeWeek ?? ctx.weekStart;
  const extra = mode === "log" ? null : await modeBlock(db, userId, ctx, mode, modeWeek);
  const stable = base.stable;
  const volatile = extra ? `${base.volatile}\n\n${extra.text}` : base.volatile;

  // Earlier messages this week as plain text, oldest first, starting with the user.
  const history = ctx.history.slice(ctx.history.findIndex((m) => m.role === "user"));
  // Photos go before the text, as the API recommends. Several photos = one message (e.g. a long workout).
  const current: Msg["content"] = images.length
    ? [
        ...images.map((image) => ({ type: "image" as const, source: { type: "base64" as const, media_type: image.mediaType, data: image.data } })),
        { type: "text", text: (text || "(photo, no text)") + (images.length > 1 ? `\n(${images.length} photos of the same thing, in order: read them together and log it once.)` : "") },
      ]
    : text;
  const messages: Msg[] = [
    ...(ctx.history.some((m) => m.role === "user") ? history : []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: current },
  ];

  const run: ToolRun = { db, ctx, messageId, touched: new Set(), mode, modeWeek, wrap: extra?.wrap ?? null, saved: null };
  const tools = toolsFor(mode);
  const planning = mode !== "log";
  const usage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let model = MODEL;
  let reply = "";
  let pending = false;

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: planning ? 16000 : 8000,
      // Retry a refused request on another model; Haiku has no server-side fallback.
      ...(MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      // Quick for logging; a bit more thought for plans, wraps and blueprint reviews.
      output_config: { effort: planning ? "medium" : "low" },
      // Cache the rules and saved foods; today's rows change every message.
      system: [
        { type: "text", text: stable, cache_control: { type: "ephemeral" } },
        { type: "text", text: volatile },
      ],
      // Also cache the growing conversation inside the tool loop.
      cache_control: { type: "ephemeral" },
      tools,
      messages,
    });
    model = res.model;
    usage.input += res.usage.input_tokens;
    usage.output += res.usage.output_tokens;
    usage.cacheRead += res.usage.cache_read_input_tokens ?? 0;
    usage.cacheWrite += res.usage.cache_creation_input_tokens ?? 0;

    const textOut = res.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();

    if (res.stop_reason === "refusal") {
      reply = "I can't help with that one. Try saying it another way.";
      break;
    }
    const calls = res.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    if (res.stop_reason !== "tool_use" || calls.length === 0) {
      reply = textOut || (res.stop_reason === "max_tokens" ? "That reply got cut off. Try a shorter message." : "");
      break;
    }

    // ask_user ends the turn: show the question, run nothing else.
    const ask = calls.find((c) => c.name === "ask_user");
    if (ask) {
      const q = (ask.input as { question?: unknown }).question;
      reply = [textOut, typeof q === "string" ? q : ""].filter(Boolean).join("\n\n");
      pending = true;
      break;
    }

    messages.push({ role: "assistant", content: res.content });
    // One at a time (rows get the next seq in order), all results in one message.
    const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
    for (const c of calls) {
      const out = await executeTool(run, c.name, c.input);
      results.push({ type: "tool_result", tool_use_id: c.id, content: out.content, is_error: out.isError });
    }
    messages.push({ role: "user", content: results });
    if (step === MAX_STEPS - 1) reply = textOut || "Saved. (Stopped early: too many steps.)";
  }

  return {
    reply: reply || "Saved.",
    entryIds: [...run.touched],
    workoutId: run.workoutId ?? null,
    pending,
    saved: run.saved ?? null,
    usage,
    model,
  };
}

/** Extra context and instructions for a planning mode. Wrap also refreshes Current numbers from the week. */
async function modeBlock(
  db: Db,
  userId: string,
  ctx: ChatContext,
  mode: Exclude<ChatMode, "log">,
  week: string,
): Promise<{ text: string; wrap?: WrapContext }> {
  if (mode === "start_week") {
    const [lastPlan, thisPlan, summaries] = await Promise.all([
      loadPlan(db, userId, addDays(week, -7)),
      loadPlan(db, userId, week),
      loadSummaries(db, userId, 2),
    ]);
    return {
      text: startWeekBlock({
        weekStart: week,
        budget: ctx.household.weekly_budget,
        currency: ctx.settings.currency,
        lastPlan,
        thisPlan,
        lastSummary: summaries.find((s) => s.week_start < week) ?? null,
        cookDays: ctx.settings.cook_days ?? [],
      }),
    };
  }
  if (mode === "wrap") {
    const wrap = await wrapContext(db, userId, week, ctx.settings, ctx.household);
    const lifts = await wrapTargets(db, userId, week);
    return { text: wrapBlock({ weekStart: week, ctx: wrap, lifts }), wrap };
  }
  const [sections, summaries, weeks] = await Promise.all([
    db.from("blueprint_sections").select("key, title, body_md").eq("user_id", userId).order("position"),
    loadSummaries(db, userId, 4),
    recentWeeks(db, userId, ctx.weekStart, ctx.settings, 4),
  ]);
  if (sections.error) throw new Error(sections.error.message);
  return {
    text: blueprintBlock({
      settings: ctx.settings,
      weeklyBudget: ctx.household.weekly_budget,
      sections: sections.data ?? [],
      summaries,
      weeks,
    }),
  };
}
