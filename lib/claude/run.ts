// One Log message: build the prompt, call Claude with tools, run the tool calls, loop until done (docs/04).
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Session } from "@/lib/server/session";
import { MODEL, anthropic, type Usage } from "./client";
import { loadContext } from "./context";
import { executeTool, type ToolRun } from "./handlers";
import { buildSystem } from "./prompts/system";
import { TOOLS } from "./tools";

type Db = Session["supabase"];
type Msg = Anthropic.Beta.BetaMessageParam;

const MAX_STEPS = 8;

export type ChatResult = {
  reply: string;
  entryIds: string[];
  workoutId: string | null;
  pending: boolean; // true when Claude asked a question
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
  image?: { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" } | null;
}): Promise<ChatResult> {
  const { db, userId, text, date, messageId, image } = opts;
  const ctx = await loadContext(db, userId, date, messageId);
  const { stable, volatile } = buildSystem(ctx);

  // Earlier messages this week as plain text, oldest first, starting with the user.
  const history = ctx.history.slice(ctx.history.findIndex((m) => m.role === "user"));
  // A photo goes before its text, as the API recommends.
  const current: Msg["content"] = image
    ? [
        { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
        { type: "text", text: text || "(photo, no text)" },
      ]
    : text;
  const messages: Msg[] = [
    ...(ctx.history.some((m) => m.role === "user") ? history : []).map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: current },
  ];

  const run: ToolRun = { db, ctx, messageId, touched: new Set() };
  const usage: Usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  let model = MODEL;
  let reply = "";
  let pending = false;

  for (let step = 0; step < MAX_STEPS; step++) {
    const res = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      // Retry a refused request on another model; Haiku has no server-side fallback.
      ...(MODEL.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const }),
      output_config: { effort: "low" },
      // Cache the rules and saved foods; today's rows change every message.
      system: [
        { type: "text", text: stable, cache_control: { type: "ephemeral" } },
        { type: "text", text: volatile },
      ],
      // Also cache the growing conversation inside the tool loop.
      cache_control: { type: "ephemeral" },
      tools: TOOLS,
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

  return { reply: reply || "Saved.", entryIds: [...run.touched], workoutId: run.workoutId ?? null, pending, usage, model };
}
