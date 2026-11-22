import { addDays, addMonths, isIsoMonth } from "@/lib/dates";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/days?month=YYYY-MM → { dates: [...] } days in that month with at least one own row.
export const GET = handle(async (req: Request) => {
  const month = new URL(req.url).searchParams.get("month");
  if (!isIsoMonth(month)) throw new HttpError(400, "Bad month");
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase
    .from("entries")
    .select("date")
    .eq("user_id", userId)
    .gte("date", `${month}-01`)
    .lte("date", addDays(`${addMonths(month, 1)}-01`, -1))
    .limit(5000);
  if (error) throw new Error(error.message);
  const dates = [...new Set((data ?? []).map((r) => r.date as string))].sort();
  return Response.json({ dates }, { headers: { "Cache-Control": "private, max-age=30" } });
});
