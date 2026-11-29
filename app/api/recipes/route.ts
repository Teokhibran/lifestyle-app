import { afterWrite } from "@/lib/game/engine";
import { recipeIn } from "@/lib/recipes/schema";
import { listRecipes } from "@/lib/recipes/server";
import { todayIn } from "@/lib/dates";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/recipes → household cookbook with this person's ratings. POST → save a recipe (+15 XP).
export const GET = handle(async () => {
  const { supabase, userId } = await requireSession();
  return Response.json({ recipes: await listRecipes(supabase, userId) });
});

export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const p = recipeIn.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, `${p.error.issues[0]?.path.join(".")}: ${p.error.issues[0]?.message}`);
  const { data, error } = await supabase.from("recipes").insert({ ...p.data, added_by: userId }).select("id").single();
  if (error) throw new HttpError(400, error.message);
  const { settings } = await getSettings(supabase);
  const game = await afterWrite(userId, { extra: [{ kind: "recipe_saved", refId: data.id, date: todayIn(settings.timezone), refTable: "recipes" }] });
  return Response.json({ id: data.id, game });
});
