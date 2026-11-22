import { z } from "zod";
import { approveProposal } from "@/lib/server/planning";
import { HttpError, handle, requireSession } from "@/lib/server/session";

const body = z.object({ id: z.string().uuid() }).strict();

// POST /api/blueprint/approve { id }
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, "Bad body");
  try {
    await approveProposal(supabase, userId, parsed.data.id);
  } catch (e) {
    throw new HttpError(409, e instanceof Error ? e.message : "Could not update the proposal");
  }
  return Response.json({ ok: true });
});
