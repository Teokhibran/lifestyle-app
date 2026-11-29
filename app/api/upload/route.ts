import { todayIn } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const MAX_BYTES = 5 * 1024 * 1024; // the client resizes to ≤1600 px first, so real photos are far smaller
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// POST /api/upload (multipart "file") → { path } in the private receipts bucket, under the user's own folder.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "No image");
  const ext = TYPES[file.type];
  if (!ext) throw new HttpError(400, "Send a JPEG, PNG or WebP image");
  if (file.size > MAX_BYTES) throw new HttpError(413, "Image is too big (max 5 MB)");

  const { settings, household } = await getSettings(supabase);
  // Recipe photos and video frames go to the household's folder in the recipes bucket (kept, not cleaned up).
  if (form?.get("folder") === "recipes") {
    const rpath = `${household.id}/${crypto.randomUUID()}.${ext}`;
    const up = await supabase.storage.from("recipes").upload(rpath, file, { contentType: file.type, upsert: false });
    if (up.error) throw new HttpError(400, up.error.message);
    return Response.json({ path: rpath });
  }
  const month = todayIn(settings.timezone).slice(0, 7);
  const path = `${userId}/${month}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("receipts")
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) throw new HttpError(400, error.message);
  return Response.json({ path });
});
