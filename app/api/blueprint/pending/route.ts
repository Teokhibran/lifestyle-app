import { pendingProposal } from "@/lib/server/planning";
import { handle, requireSession } from "@/lib/server/session";

// GET /api/blueprint/pending → the proposal waiting for approval, or null.
export const GET = handle(async () => {
  const { supabase, userId } = await requireSession();
  return Response.json({ proposal: await pendingProposal(supabase, userId) });
});
