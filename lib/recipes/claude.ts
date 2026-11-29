// One capped Haiku tool call for the cookbook: checks the household's $ cap first and records usage
// (messages, mode 'recipe') so Usage and the cap count it (docs/04 v2).
import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { MODEL, SPEND_CAP_USD, anthropic, estimateCost } from "@/lib/claude/client";
import { RECIPE_TOOLS } from "@/lib/claude/tools";
import { addMonths, monthLabel, weekStart } from "@/lib/dates";
import type { Session } from "@/lib/server/session";
import { householdMonthSpend } from "@/lib/server/usage";

export class CapReached extends Error {
  constructor(public until: string) {
    super(`Claude is paused until ${until}.`);
  }
}

export async function capCheck(db: Session["supabase"], today: string): Promise<void> {
  if (SPEND_CAP_USD <= 0) return;
  const { spent } = await householdMonthSpend(db, today.slice(0, 7));
  if (spent >= SPEND_CAP_USD) throw new CapReached(`1 ${monthLabel(addMonths(today.slice(0, 7), 1))}`);
}

export async function recipeCall<T>(o: {
  db: Session["supabase"];
  userId: string;
  today: string;
  tool: keyof typeof RECIPE_TOOLS;
  system: string;
  content: Anthropic.MessageParam["content"];
  label: string;
  maxTokens?: number;
}): Promise<{ input: T; cost: number | null }> {
  await capCheck(o.db, o.today);
  const res = await anthropic().messages.create({
    model: MODEL,
    max_tokens: o.maxTokens ?? 6000,
    system: o.system,
    tools: [RECIPE_TOOLS[o.tool] as Anthropic.Tool],
    tool_choice: { type: "tool", name: o.tool },
    messages: [{ role: "user", content: o.content }],
  });
  const usage = { input: res.usage.input_tokens, output: res.usage.output_tokens, cacheRead: res.usage.cache_read_input_tokens ?? 0, cacheWrite: res.usage.cache_creation_input_tokens ?? 0 };
  await o.db.from("messages").insert({
    user_id: o.userId,
    week_start: weekStart(o.today),
    date: o.today,
    role: "assistant",
    mode: "recipe",
    content: o.label,
    model: res.model,
    tokens_in: usage.input,
    tokens_out: usage.output,
    tokens_cache_read: usage.cacheRead,
    tokens_cache_write: usage.cacheWrite,
  });
  const block = res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
  if (!block) throw new Error(`no ${o.tool} result (stop: ${res.stop_reason})`);
  return { input: block.input as T, cost: estimateCost(res.model, usage) };
}
