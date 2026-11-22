import { loadTargets } from "@/lib/server/training";
import { handle, requireSession } from "@/lib/server/session";

// GET /api/targets → latest per lift (Current numbers) and the full history.
export const GET = handle(async () => {
  const { supabase, userId } = await requireSession();
  return Response.json(await loadTargets(supabase, userId));
});
