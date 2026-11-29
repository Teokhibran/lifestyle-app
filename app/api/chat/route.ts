import { z } from "zod";
import { SPEND_CAP_USD } from "@/lib/claude/client";
import { runChat } from "@/lib/claude/run";
import { afterWrite } from "@/lib/game/engine";
import { isIsoDate, todayIn, weekStart } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { signedUrl } from "@/lib/server/photos";
import { claudeErrorMessage, logError } from "@/lib/server/errors";
import { householdMonthSpend } from "@/lib/server/usage";

export const maxDuration = 60;

const RATE_LIMIT = 60; // messages per hour per user

const body = z
  .object({
    text: z.string().trim().max(4000).default(""),
    imagePath: z.string().max(300).nullable().optional(),
    imagePaths: z.array(z.string().max(300)).max(6).optional(), // several photos in one message
    date: z.string().refine(isIsoDate, "Bad date"),
    mode: z.enum(["log", "stock_check", "start_week", "wrap", "blueprint"]).default("log"),
    weekStart: z.string().refine(isIsoDate, "Bad week").nullable().optional(),
    // Set by the phone; a resend with the same id returns the first reply (offline queue, double taps).
    clientId: z.string().uuid().nullable().optional(),
  })
  .refine((b) => b.text || b.imagePath || b.imagePaths?.length, "Type something or add a photo");

const MEDIA = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

// POST /api/chat → Claude reads the message (and photo), saves rows with tools, and replies.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { text, date } = parsed.data;
  // stock_check is the first step of Start week.
  const mode = parsed.data.mode === "stock_check" ? "start_week" : parsed.data.mode;
  const modeWeek = parsed.data.weekStart ? weekStart(parsed.data.weekStart) : undefined;
  const imagePaths = [...new Set([parsed.data.imagePath, ...(parsed.data.imagePaths ?? [])].filter((p): p is string => !!p))].slice(0, 6);
  const imagePath = imagePaths[0] ?? null;
  const clientId = parsed.data.clientId || null;

  if (clientId) {
    const { data: seen, error: sErr } = await supabase
      .from("messages")
      .select("*")
      .eq("user_id", userId)
      .eq("client_id", clientId)
      .order("created_at");
    if (sErr) throw new Error(sErr.message);
    const first = seen?.find((m) => m.role === "user");
    const answer = seen?.find((m) => m.role === "assistant");
    if (first && answer)
      return Response.json({
        userMessage: { ...first, image_url: await signedUrl(supabase, first.image_path) },
        message: answer,
        pending: false,
        saved: null,
        duplicate: true,
      });
    // Still being answered (the first send is in flight): the phone tries again a bit later.
    if (first) throw new HttpError(409, "Still working on that message.");
  }

  // Photos live in the user's own folder (Storage RLS also enforces this).
  const images: Array<{ data: string; mediaType: (typeof MEDIA)[keyof typeof MEDIA] }> = [];
  for (const path of imagePaths) {
    const ext = path.split(".").pop()?.toLowerCase() as keyof typeof MEDIA | undefined;
    if (!path.startsWith(`${userId}/`) || path.includes("..") || !ext || !MEDIA[ext]) throw new HttpError(400, "Bad image path");
    const { data: blob, error } = await supabase.storage.from("receipts").download(path);
    if (error || !blob) throw new HttpError(404, "Photo not found. Try adding it again.");
    images.push({ data: Buffer.from(await blob.arrayBuffer()).toString("base64"), mediaType: MEDIA[ext] });
  }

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
    .insert({ user_id: userId, week_start, date, role: "user", content: text, image_path: imagePath, image_paths: imagePaths.length ? imagePaths : null, mode, client_id: clientId })
    .select("*")
    .single();
  // Two sends of the same message at once: the second one waits for the first.
  if (uErr?.code === "23505") throw new HttpError(409, "Still working on that message.");
  if (uErr) throw new Error(uErr.message);

  let result;
  try {
    result = await runChat({ db: supabase, userId, text, date, messageId: userMsg.id, images, mode, modeWeek });
  } catch (e) {
    console.error("chat failed", e);
    const msg = claudeErrorMessage(e, "Something went wrong talking to Claude. Try again.");
    await logError(supabase, userId, `chat:${mode}`, e, msg);
    // Free the id so Retry runs it again instead of waiting for a reply that will never come.
    if (clientId) await supabase.from("messages").update({ client_id: null }).eq("id", userMsg.id);
    return Response.json({ error: msg, userMessage: userMsg }, { status: 502 });
  }

  const { data: reply, error: aErr } = await supabase
    .from("messages")
    .insert({
      user_id: userId,
      week_start,
      date,
      role: "assistant",
      mode,
      client_id: clientId,
      content: result.reply,
      entry_ids: result.entryIds,
      workout_id: result.workoutId,
      model: result.model,
      tokens_in: result.usage.input,
      tokens_out: result.usage.output,
      tokens_cache_read: result.usage.cacheRead,
      tokens_cache_write: result.usage.cacheWrite,
    })
    .select("*")
    .single();
  if (aErr) throw new Error(aErr.message);

  // Game: pay for what this message logged (idempotent per row), shown as one line under the reply.
  const game = await afterWrite(userId, { entryIds: result.entryIds, workoutId: result.workoutId });

  return Response.json({
    userMessage: { ...userMsg, image_url: await signedUrl(supabase, imagePath), image_urls: await Promise.all(imagePaths.map((p) => signedUrl(supabase, p))) },
    message: reply,
    pending: result.pending,
    saved: result.saved,
    game,
  });
});
