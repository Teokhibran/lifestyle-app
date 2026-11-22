import { isIsoDate } from "@/lib/dates";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/messages?date=YYYY-MM-DD → the Log conversation for that day.
export const GET = handle(async (req: Request) => {
  const date = new URL(req.url).searchParams.get("date");
  if (!isIsoDate(date)) throw new HttpError(400, "Bad date");
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase
    .from("messages")
    .select("id, role, content, date, entry_ids, created_at")
    .eq("user_id", userId)
    .eq("date", date)
    .order("created_at");
  if (error) throw new Error(error.message);
  return Response.json({ messages: data });
});
