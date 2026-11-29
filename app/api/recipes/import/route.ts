import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z
  .object({
    url: z.string().url().max(2000).optional(),
    imagePaths: z.array(z.string().max(300)).max(8).optional(),
    text: z.string().max(8000).optional(),
    kind: z.enum(["photo", "video"]).optional(),
  })
  .refine((b) => b.url || b.imagePaths?.length || b.text, "Send a link, photos or text");

// POST /api/recipes/import → creates the job; POST /:id runs it while the phone polls GET /:id for the step text.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, p.error.issues[0]?.message ?? "Bad body");
  const input = p.data;
  const inputType = input.url ? "url" : input.imagePaths?.length ? (input.kind ?? "photo") : "text";
  const { data: job, error } = await supabase.from("recipe_imports").insert({ user_id: userId, input_type: inputType, input, status: "queued", step_text: "Starting" }).select("id").single();
  if (error) throw new HttpError(400, error.message);
  return Response.json({ importId: job.id });
});
