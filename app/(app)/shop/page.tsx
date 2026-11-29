import { ShopView } from "@/components/game/ShopView";
import { Screen } from "@/components/Screen";
import { requireSession } from "@/lib/server/session";

export const metadata = { title: "Shop" };

export default async function ShopPage() {
  const { supabase, userId } = await requireSession();
  const [items, purchases, st, players] = await Promise.all([
    supabase.from("shop_items").select("id, title, price_coins, added_by").eq("active", true).order("price_coins"),
    supabase.from("purchases").select("id, title, user_id, at, coins").order("at", { ascending: false }).limit(30),
    supabase.from("game_state").select("coins").eq("user_id", userId).maybeSingle(),
    supabase.rpc("household_players", { p_week: null }),
  ]);
  const names = Object.fromEntries(((players.data ?? []) as Array<{ user_id: string; display_name: string }>).map((p) => [p.user_id, p.display_name]));
  return (
    <Screen title="Reward shop">
      <ShopView items={items.data ?? []} purchases={purchases.data ?? []} coins={st.data?.coins ?? 0} names={names} meId={userId} />
    </Screen>
  );
}
