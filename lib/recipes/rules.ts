// Per-person rule flags and swaps (docs/11), built from the person's blueprint "rules" section.
// Swaps are shown per person and applied when they cook or plan, never by rewriting the shared recipe.
import type { Ingredient } from "./types";

export type PersonRules = { noPork: boolean; riceSwap: string | null };
export type Flag = { ingredient: string; rule: "pork" | "rice"; swap: string };

const PORK = /\b(pork|bacon|ham|sausages?|pepperoni|lard|chorizo|prosciutto|pancetta|salami|guanciale|hot dogs?|spam)\b/i;
const RICE = /\brice\b(?!\s*(vinegar|paper|wine|noodles?))/i;

export function rulesFrom(rulesText: string | null | undefined): PersonRules {
  const t = rulesText ?? "";
  const riceLine = t.split("\n").find((l) => /no rice|instead of .*rice|rice\s*(→|->)/i.test(l));
  let riceSwap: string | null = null;
  if (riceLine) {
    const m = riceLine.match(/instead of[^:]*:\s*([^,(]+(?:,\s*or\s*[^,(]+)?)/i) ?? riceLine.match(/rice\s*(?:→|->)\s*(.+)/i);
    riceSwap = (m?.[1] ?? "250 g sweet potato, or 1 tortilla + 20 g mozzarella").replace(/\.$/, "").trim();
  }
  return { noPork: /no pork|halal/i.test(t), riceSwap };
}

export function flagsFor(ingredients: Pick<Ingredient, "name">[], r: PersonRules): Flag[] {
  const out: Flag[] = [];
  for (const i of ingredients) {
    if (r.noPork && PORK.test(i.name)) out.push({ ingredient: i.name, rule: "pork", swap: porkSwap(i.name) });
    else if (r.riceSwap && RICE.test(i.name)) out.push({ ingredient: i.name, rule: "rice", swap: r.riceSwap });
  }
  return out;
}

function porkSwap(name: string): string {
  if (/bacon/i.test(name)) return "turkey bacon";
  if (/sausage|chorizo|hot dog/i.test(name)) return "chicken or beef sausage";
  if (/ham|prosciutto|salami|pepperoni/i.test(name)) return "turkey or beef version";
  if (/lard/i.test(name)) return "butter or oil";
  return "chicken, turkey or beef";
}
