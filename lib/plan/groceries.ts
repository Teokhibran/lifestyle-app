// Household grocery list from both boards (docs/11): ingredient grams of every planned portion, minus what's
// at home, grouped by store, priced from known prices. Pure.
export type GIngredient = { name: string; grams: number | null; qty_text: string; est_price?: number | null };
export type GRecipe = { id: string; title: string; servings: number; ingredients: GIngredient[]; cost_per_serving: number | null };
export type Planned = { recipe_id: string; servings: number; who: string };
export type PriceRef = { name: string; aliases?: string[]; grams: number; cost: number }; // e.g. a saved food: 100 g costs $0.60
export type GroceryItem = { name: string; amount_text: string; grams: number | null; est_price: number | null; store: string; checked: boolean; checked_by: string | null; from_users: string[]; recipe_ids: string[] };

const STORES: Array<[RegExp, string]> = [
  [/chicken|beef|turkey|tofu|fish|salmon|tuna|egg/, "Aldi"],
  [/yogurt|chia|banana|mozzarella|cheese|butter|broccoli|onion/, "Trader Joe's"],
  [/sweet potato|potato|tomato|beans|spinach|vegetable|veg|pepper|garlic|lettuce/, "Mariano's"],
  [/whey|milk|bread|toast|tortilla|oat|rice|pasta|oil|honey|sauce|spice|salt|peanut/, "Target"],
];
export const storeFor = (name: string) => STORES.find(([re]) => re.test(name.toLowerCase()))?.[1] ?? "Any store";

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)|,.*$/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
/** Rough packs people buy, to round the list (grams). */
const PACKS: Array<[RegExp, number]> = [
  [/chicken breast/, 450],
  [/ground (beef|turkey)/, 450],
  [/egg white/, 900],
  [/greek yogurt|yogurt/, 900],
  [/sweet potato/, 450],
  [/kidney beans|black beans|beans/, 425],
  [/canned tomatoes|tomatoes/, 400],
  [/mozzarella|cheese/, 225],
  [/broccoli|spinach/, 340],
  [/tortilla/, 450],
];

export function buildList(o: { planned: Planned[]; recipes: GRecipe[]; atHome: string[]; prices: PriceRef[]; previous?: GroceryItem[] }): { items: GroceryItem[]; total: number } {
  const byId = new Map(o.recipes.map((r) => [r.id, r]));
  const home = o.atHome.map(norm);
  const agg = new Map<string, { name: string; grams: number; texts: string[]; price: number | null; who: Set<string>; recipes: Set<string> }>();
  for (const p of o.planned) {
    const r = byId.get(p.recipe_id);
    if (!r) continue;
    const scale = p.servings / (r.servings || 1);
    const knownGrams = r.ingredients.reduce((a, i) => a + (i.grams ?? 0), 0);
    for (const i of r.ingredients) {
      const key = norm(i.name);
      if (!key || home.some((h) => h && (h === key || key.includes(h) || h.includes(key)))) continue;
      const e = agg.get(key) ?? { name: i.name, grams: 0, texts: [], price: null, who: new Set(), recipes: new Set() };
      const g = i.grams != null ? i.grams * scale : 0;
      e.grams += g;
      if (i.grams == null && i.qty_text) e.texts.push(i.qty_text);
      // Price: a known price per gram, else the ingredient's estimate, else its gram share of the whole recipe's cost
      // (g is already scaled to the planned servings).
      const ref = o.prices.find((pr) => [pr.name, ...(pr.aliases ?? [])].map(norm).some((x) => x === key || (x.length > 3 && key.includes(x))));
      const add = ref && g ? (ref.cost / ref.grams) * g : i.est_price != null ? i.est_price * scale : r.cost_per_serving != null && knownGrams && g ? (r.cost_per_serving * (r.servings || 1) * g) / knownGrams : null;
      if (add != null) e.price = (e.price ?? 0) + add;
      e.who.add(p.who);
      e.recipes.add(r.id);
      agg.set(key, e);
    }
  }
  const prev = new Map((o.previous ?? []).map((i) => [norm(i.name), i]));
  const items = [...agg.entries()].map(([key, e]): GroceryItem => {
    const pack = PACKS.find(([re]) => re.test(key))?.[1];
    const grams = e.grams ? (pack ? Math.ceil(e.grams / pack) * pack : Math.round(e.grams)) : null;
    const price = e.price == null ? null : Math.round((pack && e.grams ? (e.price * grams!) / e.grams : e.price) * 100) / 100;
    const was = prev.get(key);
    return {
      name: e.name,
      amount_text: grams ? `${grams >= 1000 ? `${(grams / 1000).toFixed(1)} kg` : `${grams} g`}${pack ? ` (${Math.round(grams / pack)} pack${grams / pack > 1 ? "s" : ""})` : ""}` : e.texts[0] ?? "",
      grams,
      est_price: price,
      store: storeFor(key),
      checked: was?.checked ?? false,
      checked_by: was?.checked_by ?? null,
      from_users: [...e.who],
      recipe_ids: [...e.recipes],
    };
  });
  items.sort((a, b) => a.store.localeCompare(b.store) || a.name.localeCompare(b.name));
  return { items, total: Math.round(items.reduce((a, i) => a + (i.est_price ?? 0), 0) * 100) / 100 };
}
