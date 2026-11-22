import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { SPEND_CAP_USD } from "@/lib/claude/client";
import { runChat } from "@/lib/claude/run";
import { isIsoDate, todayIn, weekStart } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { householdMonthSpend } from "@/lib/server/usage";

export const maxDuration = 60;

const RATE_LIMIT = 60; // messages per hour per user

const body = z.object({
  text: z.string().trim().min(1, "Type something").max(4000),
  date: z.string().refine(isIsoDate, "Bad date"),
  mode: z.literal("log").optional(),
});

// POST /api/chat → Claude reads the message, saves rows with tools, and replies.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { text, date } = parsed.data;

  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count, error: cErr } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("role", "user")
    .gte("created_at", since);
  if (cErr) throw new Error(cErr.message);
  if ((count ?? 0) >= RATE_LIMIT) throw new HttpError(429, "Too many messages this hour. Try again in a bit.");

  // Monthly spending cap for the household (estimate from stored token counts).
  if (SPEND_CAP_USD > 0) {
    const { settings } = await getSettings(supabase);
    const { spent } = await householdMonthSpend(supabase, todayIn(settings.timezone).slice(0, 7));
    if (spent >= SPEND_CAP_USD)
      throw new HttpError(
        429,
        `This month's Claude budget ($${SPEND_CAP_USD.toFixed(2)}) is used up. Quick add and + Add row on Today still work.`,
      );
  }

  const week_start = weekStart(date);
  const { data: userMsg, error: uErr } = await supabase
    .from("messages")
    .insert({ user_id: userId, week_start, date, role: "user", content: text })
    .select("*")
    .single();
  if (uErr) throw new Error(uErr.message);

  let result;
  try {
    result = await runChat({ db: supabase, userId, text, date, messageId: userMsg.id });
  } catch (e) {
    console.error("chat failed", e);
    const msg =
      e instanceof Error && e.message.includes("ANTHROPIC_API_KEY")
        ? "Claude isn't set up yet (no API key on the server)."
        : e instanceof Anthropic.RateLimitError || e instanceof Anthropic.InternalServerError
          ? "Claude is busy right now. Try again in a minute."
          : e instanceof Anthropic.APIConnectionError
            ? "Couldn't reach Claude. Try again."
            : "Something went wrong talking to Claude. Try again.";
    return Response.json({ error: msg, userMessage: userMsg }, { status: 502 });
  }

  const { data: reply, error: aErr } = await supabase
    .from("messages")
    .insert({
      user_id: userId,
      week_start,
      date,
      role: "assistant",
      content: result.reply,
      entry_ids: result.entryIds,
      model: result.model,
      tokens_in: result.usage.input,
      tokens_out: result.usage.output,
      tokens_cache_read: result.usage.cacheRead,
      tokens_cache_write: result.usage.cacheWrite,
    })
    .select("*")
    .single();
  if (aErr) throw new Error(aErr.message);

  return Response.json({ userMessage: userMsg, message: reply, pending: result.pending });
});
