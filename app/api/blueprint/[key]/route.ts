import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// PATCH /api/blueprint/:key { body_md, title? } → edit one note section (creates it if missing).
const body = z.object({ body_md: z.string().max(12000), title: z.string().trim().min(1).max(80).optional() }).strict();

export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/blueprint/[key]">) => {
  const { key } = await ctx.params;
  if (!/^[a-z_]{1,40}$/.test(key)) throw new HttpError(400, "Bad key");
  const { supabase, userId } = await requireSession();
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { data, error } = await supabase
    .from("blueprint_sections")
    .upsert(
      { user_id: userId, key, body_md: parsed.data.body_md, ...(parsed.data.title ? { title: parsed.data.title } : { title: key.replace(/_/g, " ") }) },
      { onConflict: "user_id,key" },
    )
    .select("key, title, body_md, position")
    .single();
  if (error) throw new HttpError(400, error.message);
  return Response.json({ section: data });
});
