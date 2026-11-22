import { parseFoodsCsv } from "@/lib/csv";
import { importFoods } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// Saved foods from the old tracker's CSV: id (→ slug), name, serving, aliases (";"-separated), nutrients, cost, currency.
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Attach a CSV file");
  if (file.size > 2_000_000) throw new HttpError(413, "File is larger than 2 MB");
  const { rows, errors } = parseFoodsCsv(await file.text());
  const result = await importFoods(supabase, userId, rows, errors);
  return Response.json({ ...result, errors: result.errors.slice(0, 10) });
});
