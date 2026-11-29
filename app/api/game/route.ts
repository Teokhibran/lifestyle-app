import { loadGameHome } from "@/lib/game/home";
import { handle, requireSession } from "@/lib/server/session";

// GET /api/game → { me: {state, streaks, quests, dayReport?}, partner? } (boss in Phase 12).
export const GET = handle(async () => Response.json(await loadGameHome(await requireSession())));
