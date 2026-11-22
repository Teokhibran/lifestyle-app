import { todayIn } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { handle, requireSession } from "@/lib/server/session";
import { monthUsage } from "@/lib/server/usage";

// GET /api/usage → { month: { tokens_in, tokens_out, est_cost, ... } } for this calendar month.
export const GET = handle(async () => {
  const { supabase, userId } = await requireSession();
  const { settings } = await getSettings(supabase);
  const month = todayIn(settings.timezone).slice(0, 7);
  return Response.json({ month: await monthUsage(supabase, userId, month) });
});
