import { todayIn } from "@/lib/dates";
import { CapReached } from "@/lib/recipes/claude";
import { NeedsMedia, runImport, type ImportInput } from "@/lib/recipes/import";
import { getSettings } from "@/lib/server/data";
import { claudeErrorMessage, logError } from "@/lib/server/errors";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/recipes/import/:id → { status, stepText, draft?, error? } (polled every 1.5 s).
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/recipes/import/[id]">) => {
  const { id } = await ctx.params;
  const { supabase } = await requireSession();
  const { data } = await supabase.from("recipe_imports").select("status, step_text, recipe_draft, error").eq("id", id).maybeSingle();
  if (!data) throw new HttpError(404, "Not found");
  return Response.json({ status: data.status, stepText: data.step_text, draft: data.recipe_draft, error: data.error });
});

export const maxDuration = 60;

// POST /api/recipes/import/:id → runs a queued import and returns the draft (or the error).
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/recipes/import/[id]">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const { data: job } = await supabase.from("recipe_imports").select("id, status, input, recipe_draft").eq("id", id).maybeSingle();
  if (!job) throw new HttpError(404, "Not found");
  if (job.status === "done") return Response.json({ status: "done", draft: job.recipe_draft });
  if (job.status !== "queued") throw new HttpError(409, "Already running");
  const { settings } = await getSettings(supabase);
  try {
    const draft = await runImport({ db: supabase, userId, today: todayIn(settings.timezone), importId: id, input: job.input as ImportInput, currency: settings.currency });
    await supabase.from("recipe_imports").update({ status: "done", step_text: "Ready", recipe_draft: draft }).eq("id", id);
    return Response.json({ status: "done", draft });
  } catch (e) {
    const needs = e instanceof NeedsMedia;
    const shown = needs
      ? "No ingredient list in that post. Send a screen recording (Video) or screenshots (Photo) of the recipe instead."
      : e instanceof CapReached
        ? `${e.message} Links with recipe data and manual recipes still work.`
        : e instanceof Error && !("status" in e)
          ? e.message
          : claudeErrorMessage(e, "Couldn't read that recipe. Try again.");
    await supabase.from("recipe_imports").update({ status: needs ? "needs_media" : "failed", error: shown }).eq("id", id);
    if (!needs) await logError(supabase, userId, "recipes/import", e, shown);
    return Response.json({ status: needs ? "needs_media" : "failed", error: shown });
  }
});
