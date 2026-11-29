import { z } from "zod";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET /api/shop → household rewards + shared purchase history. POST { title, price_coins, icon? } adds one.
export const GET = handle(async () => {
  const { supabase } = await requireSession();
  const [items, purchases] = await Promise.all([
    supabase.from("shop_items").select("*").eq("active", true).order("price_coins"),
    supabase.from("purchases").select("*").order("at", { ascending: false }).limit(30),
  ]);
  return Response.json({ items: items.data ?? [], purchases: purchases.data ?? [] });
});

const body = z.object({ title: z.string().trim().min(1).max(80), price_coins: z.number().int().min(1).max(100000), icon: z.string().max(30).nullable().optional() }).strict();
export const POST = handle(async (req: Request) => {
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "A name and a whole-number coin price");
  const { data, error } = await supabase.from("shop_items").insert({ ...p.data, added_by: userId }).select("*").single();
  if (error) throw new HttpError(400, error.message);
  return Response.json({ item: data });
});
