import { foodCreate } from "@/lib/food-schema";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/foods?q= → saved foods, most used first. POST → create.
export const GET = handle(async (req: Request) => {
  const q = new URL(req.url).searchParams.get("q")?.trim().toLowerCase() ?? "";
  const { supabase, userId } = await requireSession();
  const { data, error } = await supabase
    .from("foods")
    .select("*")
    .eq("user_id", userId)
    .order("times_used", { ascending: false })
    .order("name");
  if (error) throw new Error(error.message);
  const foods = q
    ? (data ?? []).filter((f) =>
        [f.name, f.slug, ...(f.aliases ?? [])].some((s: string) => s.toLowerCase().includes(q)),
      )
    : (data ?? []);
  return Response.json({ foods });
});

export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const parsed = foodCreate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Bad body");
  const { data, error } = await supabase
    .from("foods")
    .insert({ ...parsed.data, user_id: userId })
    .select("*")
    .single();
  if (error) throw new HttpError(error.code === "23505" ? 409 : 400, error.code === "23505" ? "That slug is taken" : error.message);
  return Response.json({ food: data });
});
