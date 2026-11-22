import { settingsPatch } from "@/lib/settings";
import { getSettings, updateSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

export const GET = handle(async () => {
  const { supabase } = await requireSession();
  return Response.json(await getSettings(supabase));
});

export const PATCH = handle(async (req: Request) => {
  const { supabase } = await requireSession();
  const parsed = settingsPatch.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, issue ? `${issue.path.join(".")}: ${issue.message}` : "Bad body");
  }
  return Response.json(await updateSettings(supabase, parsed.data));
});
