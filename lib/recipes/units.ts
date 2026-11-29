// Amounts as written → grams (docs/11). Weights are exact; volumes and pieces use a lookup and are approx.
const WEIGHT: Record<string, number> = { g: 1, gram: 1, grams: 1, kg: 1000, oz: 28.35, ounce: 28.35, ounces: 28.35, lb: 453.6, lbs: 453.6, pound: 453.6, pounds: 453.6 };
const VOLUME_ML: Record<string, number> = { ml: 1, l: 1000, liter: 1000, litre: 1000, cup: 240, cups: 240, c: 240, tbsp: 15, tablespoon: 15, tablespoons: 15, tbs: 15, tsp: 5, teaspoon: 5, teaspoons: 5, "fl oz": 30 };
// grams per ml for common things (water = 1).
const DENSITY: Array<[RegExp, number]> = [
  [/oil|butter|ghee/, 0.9],
  [/flour/, 0.53],
  [/sugar|honey|syrup/, 0.85],
  [/rice|quinoa|lentil|oat/, 0.8],
  [/cheese|mozzarella|parmesan/, 0.45],
  [/spinach|kale|lettuce|greens/, 0.15],
  [/broccoli|cauliflower|beans|corn|peas/, 0.6],
  [/yogurt|milk|cream|broth|stock|water|sauce|salsa|tomato/, 1.03],
  [/salt/, 1.2],
  [/spice|paprika|cumin|chili powder|pepper|garlic powder|oregano|cinnamon/, 0.5],
];
// grams per piece.
const PIECE: Array<[RegExp, number]> = [
  [/egg white/, 33],
  [/egg/, 50],
  [/banana/, 118],
  [/onion/, 110],
  [/garlic|clove/, 5],
  [/tortilla|wrap/, 45],
  [/sweet potato/, 200],
  [/potato/, 170],
  [/tomato/, 120],
  [/bell pepper|pepper/, 120],
  [/chicken breast/, 200],
  [/slice|bread|toast/, 30],
  [/apple/, 180],
  [/lemon|lime/, 60],
  [/avocado/, 150],
  [/can\b/, 400],
  [/scoop/, 31],
];
const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };

/** "1 1/2", "1½", "0.5", "2-3" (→ 2.5) → number. */
export function parseQty(s: string): number | null {
  let t = s.trim();
  for (const [k, v] of Object.entries(FRACTIONS)) t = t.replace(k, ` ${v}`);
  const range = t.match(/^(\d+(?:\.\d+)?)\s*(?:-|–|to)\s*(\d+(?:\.\d+)?)/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const parts = t.split(/\s+/).filter(Boolean);
  let total = 0;
  let any = false;
  for (const p of parts) {
    const frac = p.match(/^(\d+)\/(\d+)$/);
    if (frac) {
      total += Number(frac[1]) / Number(frac[2]);
      any = true;
    } else if (/^\d+(?:\.\d+)?$/.test(p)) {
      total += Number(p);
      any = true;
    } else break;
  }
  return any ? total : null;
}

/** One ingredient line → { name, grams, qty_text, approx }. */
export function parseIngredientLine(line: string): { name: string; grams: number | null; qty_text: string; approx: boolean } {
  const qty_text = line.replace(/\s+/g, " ").trim();
  const m = qty_text.match(/^([\d\s./½¼¾⅓⅔⅛–-]+(?:to\s+[\d./]+)?)\s*(fl oz|[a-zA-Z]+\.?)?\s*(?:of\s+)?(.*)$/);
  if (!m || !/\d|[½¼¾⅓⅔⅛]/.test(m[1])) return { name: clean(qty_text), grams: null, qty_text, approx: true };
  const qty = parseQty(m[1]);
  const unit = (m[2] ?? "").toLowerCase().replace(/\.$/, "");
  const rest = m[3] ?? "";
  const name = clean(WEIGHT[unit] || VOLUME_ML[unit] || unit === "" ? rest : `${m[2]} ${rest}`);
  const g = qty == null ? null : toGrams(qty, unit, name);
  return { name, grams: g?.grams ?? null, qty_text, approx: g?.approx ?? true };
}

export function toGrams(qty: number, unit: string, name: string): { grams: number | null; approx: boolean } {
  const u = unit.toLowerCase();
  const n = name.toLowerCase();
  if (WEIGHT[u]) return { grams: round(qty * WEIGHT[u]), approx: false };
  if (VOLUME_ML[u]) {
    const d = DENSITY.find(([re]) => re.test(n))?.[1] ?? 1;
    return { grams: round(qty * VOLUME_ML[u] * d), approx: true };
  }
  const piece = PIECE.find(([re]) => re.test(`${u} ${n}`))?.[1];
  if (piece) return { grams: round(qty * piece), approx: true };
  return { grams: null, approx: true };
}

const round = (g: number) => (g >= 20 ? Math.round(g) : Math.round(g * 10) / 10);
function clean(s: string): string {
  return s.replace(/\(.*?\)/g, "").replace(/,.*$/, "").replace(/\s+/g, " ").trim().toLowerCase() || s.trim().toLowerCase();
}
