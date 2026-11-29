import { z } from "zod";
import { isIsoDate, weekStart } from "@/lib/dates";
import { rebuildGroceries } from "@/lib/plan/server";
import type { GroceryItem } from "@/lib/plan/groceries";
import { HttpError, handle, requireSession } from "@/lib/server/session";

// GET → the household list (rebuilt from both boards). PATCH { name, checked } ticks an item; ticked → pantry.
export const GET = handle(async (_req: Request, ctx: RouteContext<"/api/grocery/[weekStart]">) => {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  const { supabase, userId } = await requireSession();
  return Response.json(await rebuildGroceries(supabase, userId, weekStart(raw)));
});

const body = z.object({ name: z.string().max(120), checked: z.boolean() }).strict();
export const PATCH = handle(async (req: Request, ctx: RouteContext<"/api/grocery/[weekStart]">) => {
  const { weekStart: raw } = await ctx.params;
  if (!isIsoDate(raw)) throw new HttpError(400, "Bad date");
  const { supabase, userId } = await requireSession();
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) throw new HttpError(400, "Bad body");
  const { data: list } = await supabase.from("grocery_lists").select("id, items").eq("week_start", weekStart(raw)).maybeSingle();
  if (!list) throw new HttpError(404, "No list yet");
  const items = (list.items as GroceryItem[]).map((i) => (i.name === p.data.name ? { ...i, checked: p.data.checked, checked_by: p.data.checked ? userId : null } : i));
  await supabase.from("grocery_lists").update({ items }).eq("id", list.id);
  if (p.data.checked) await supabase.from("pantry_items").upsert({ name: p.data.name.toLowerCase(), state: "full", source: "grocery_tick" }, { onConflict: "household_id,name" });
  return Response.json({ items });
});
