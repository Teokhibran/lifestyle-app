// Cookbook reads/writes as the signed-in person (household RLS).
import "server-only";
import type { Session } from "@/lib/server/session";
import { signedUrls } from "@/lib/server/photos";
import { rulesFrom, type PersonRules } from "./rules";

type Db = Session["supabase"];
export type RecipeRow = {
  id: string;
  title: string;
  photo_path: string | null;
  photo_url: string | null;
  source_type: string;
  source_url: string | null;
  servings: number;
  prep_min: number | null;
  cook_min: number | null;
  tags: string[];
  ingredients: Array<{ name: string; grams: number | null; qty_text: string; approx: boolean; est_price?: number | null }>;
  steps: Array<{ n: number; text: string; timer_sec: number | null }>;
  per_serving: Record<string, number | null | string>;
  changes: string[];
  numbers_pending: boolean;
  times_cooked: number;
  added_by: string;
  created_at: string;
  rating?: number | null;
  is_favourite?: boolean;
  my_version?: Record<string, unknown> | null;
  image?: string | null;
};

export async function listRecipes(db: Db, userId: string, opts: { id?: string } = {}): Promise<RecipeRow[]> {
  let q = db.from("recipes").select("*").eq("archived", false).order("created_at", { ascending: false });
  if (opts.id) q = q.eq("id", opts.id);
  const [{ data, error }, { data: ratings }] = await Promise.all([q, db.from("recipe_ratings").select("recipe_id, rating, is_favourite, my_version").eq("user_id", userId)]);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as RecipeRow[];
  const r = new Map((ratings ?? []).map((x) => [x.recipe_id, x]));
  const urls = await signedRecipeUrls(db, rows.map((x) => x.photo_path).filter((p): p is string => !!p));
  return rows.map((x) => ({
    ...x,
    rating: r.get(x.id)?.rating ?? null,
    is_favourite: r.get(x.id)?.is_favourite ?? false,
    my_version: r.get(x.id)?.my_version ?? null,
    image: (x.photo_path ? urls[x.photo_path] : null) ?? x.photo_url,
  }));
}

async function signedRecipeUrls(db: Db, paths: string[]): Promise<Record<string, string | null>> {
  if (!paths.length) return {};
  const { data } = await db.storage.from("recipes").createSignedUrls(paths, 3600);
  return Object.fromEntries((data ?? []).map((d) => [d.path ?? "", d.signedUrl ?? null]));
}
void signedUrls;

export async function myRules(db: Db, userId: string): Promise<PersonRules> {
  const { data } = await db.from("blueprint_sections").select("body_md").eq("user_id", userId).eq("key", "rules").maybeSingle();
  return rulesFrom(data?.body_md);
}
