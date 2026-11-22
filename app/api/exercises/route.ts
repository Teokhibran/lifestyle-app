import { loadProgram } from "@/lib/server/training";
import { HttpError, handle, requireSession } from "@/lib/server/session";
import { exerciseCreate, exercisePatch } from "@/lib/workout-schema";

// GET /api/exercises → the program. POST → add an exercise to the end of its session.
export const GET = handle(async () => {
  const { supabase, userId } = await requireSession();
  return Response.json({ exercises: await loadProgram(supabase, userId) });
});

export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const raw = await req.json().catch(() => null);
  const base = exerciseCreate.safeParse(raw);
  const full = exercisePatch.safeParse(raw);
  if (!base.success || !full.success)
    throw new HttpError(400, (base.error ?? full.error)?.issues[0]?.message ?? "Bad body");
  const { count } = await supabase
    .from("exercises")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("session_type", base.data.session_type);
  const { data, error } = await supabase
    .from("exercises")
    .insert({ position: (count ?? 0) + 1, ...full.data, user_id: userId })
    .select("*")
    .single();
  if (error) throw new HttpError(400, error.message);
  return Response.json({ exercise: data });
});
