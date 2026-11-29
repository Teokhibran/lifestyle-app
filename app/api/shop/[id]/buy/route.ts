import { adminClient } from "@/lib/supabase/admin";
import { getSettings } from "@/lib/server/data";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// POST /api/shop/:id/buy → the buyer's coins pay for it (never the partner's); shared history row.
export const POST = handle(async (_req: Request, ctx: RouteContext<"/api/shop/[id]/buy">) => {
  const { id } = await ctx.params;
  const { supabase, userId } = await requireSession();
  const { data: item } = await supabase.from("shop_items").select("id, title, price_coins, household_id, active").eq("id", id).maybeSingle();
  if (!item || !item.active) throw new HttpError(404, "No such reward");
  const { household } = await getSettings(supabase);
  if (item.household_id !== household.id) throw new HttpError(403, "Not your household's reward");
  const db = adminClient();
  // Spend only if the buyer has enough (one conditional update, so two taps can't overspend).
  const { data: st } = await db.from("game_state").select("coins").eq("user_id", userId).maybeSingle();
  if (!st || st.coins < item.price_coins) throw new HttpError(400, `Not enough coins (${st?.coins ?? 0} of ${item.price_coins}).`);
  const { data: paid } = await db.from("game_state").update({ coins: st.coins - item.price_coins }).eq("user_id", userId).eq("coins", st.coins).select("coins");
  if (!paid?.length) throw new HttpError(409, "Try again.");
  await db.from("purchases").insert({ household_id: household.id, shop_item_id: item.id, title: item.title, user_id: userId, coins: item.price_coins });
  return Response.json({ coins: paid[0].coins });
});
