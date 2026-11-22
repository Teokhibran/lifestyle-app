import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/blueprint → note sections in order.
export const GET = handle(async () => {
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase
    .from("blueprint_sections")
    .select("key, title, body_md, position")
    .eq("user_id", userId)
    .order("position");
  if (error) throw new HttpError(400, error.message);
  return Response.json({ sections: data });
});
