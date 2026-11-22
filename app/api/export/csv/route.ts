import { toCsv } from "@/lib/csv";
import { isIsoDate, weekStart } from "@/lib/dates";
import { exportEntries } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// ?weekStart=YYYY-MM-DD for one week (any date snaps to its Sunday); no parameter = everything.
export const GET = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const param = new URL(req.url).searchParams.get("weekStart");
  if (param && !isIsoDate(param)) throw new HttpError(400, "weekStart must be YYYY-MM-DD");
  const start = param ? weekStart(param) : undefined;
  const entries = await exportEntries(supabase, userId, start);
  const name = start ? `eats-week-${start}.csv` : `eats-all.csv`;
  return new Response(toCsv(entries), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
});
