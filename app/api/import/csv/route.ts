import { parseCsv } from "@/lib/csv";
import { importEntries } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

export const maxDuration = 60;

// multipart form with a "file" field. Upserts by legacy_id (the CSV id column).
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a CSV file");
  if (file.size > 5_000_000) throw new HttpError(413, "File is larger than 5 MB");
  const { rows, errors } = parseCsv(await file.text());
  const result = await importEntries(supabase, userId, rows, errors);
  return Response.json({ ...result, errors: result.errors.slice(0, 10) });
});
