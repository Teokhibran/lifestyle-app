#!/usr/bin/env python3
"""Seed the household cookbook with Teo's rotation from the blueprint "Cooking" section (docs/11). No Claude.

Usage: python3 scripts/seed-recipes.py [email] | psql "$SUPABASE_DB_URL"
Default user: the first ALLOWED_EMAILS entry; recipes go to that person's household. Safe to re-run:
a seed recipe with the same title is left alone. Numbers come from the blueprint; where it gives none
they stay null (unknown), never 0.
"""
import json, pathlib, sys

root = pathlib.Path(__file__).resolve().parent.parent
env = dict(l.split("=", 1) for l in (root / ".env.local").read_text().splitlines() if "=" in l and not l.startswith("#"))
email = (sys.argv[1] if len(sys.argv) > 1 else env["ALLOWED_EMAILS"].split(",")[0]).strip().lower()


def ing(name, grams=None, qty=None, approx=False):
    return {"name": name, "grams": grams, "qty_text": qty or (f"{grams} g" if grams is not None else ""), "approx": approx}


def steps(*texts):
    return [{"n": i + 1, "text": t, "timer_sec": None} for i, t in enumerate(texts)]


# title, servings, tags, ingredients, steps, per serving (kcal, protein, cost) or None
R = [
    ("Egg scramble breakfast", 1, ["breakfast", "high-protein", "quick"],
     [ing("eggs", 100, "2 eggs", True), ing("liquid egg whites", 100), ing("frozen spinach", 75), ing("oil", 4.5, "1 tsp", True),
      ing("whole-wheat toast", 60, "2 slices", True), ing("banana", 118, "1 banana", True)],
     steps("Heat the oil in a non-stick pan on medium.", "Add the spinach and cook 2 minutes until the water is gone.",
           "Pour in the eggs and egg whites; stir slowly until just set.", "Serve with the toast and the banana."),
     (520, 35, 2.00)),
    ("Whey mung bean bowl", 1, ["breakfast", "high-protein"],
     [ing("whey", 31, "1 scoop"), ing("milk", None, "a splash"), ing("cooked mung beans", None, "1 portion"), ing("banana", 118, "1 banana", True),
      ing("peanut butter", None, "1 tsp (trim on 1,900 days)")],
     steps("Stir the whey into the milk until smooth.", "Add the mung beans, sliced banana and peanut butter."),
     (680, 58, None)),
    ("Chia Greek yogurt pudding", 3, ["breakfast", "batch", "no-cook"],
     [ing("plain greek yogurt", 500), ing("chia seeds", 120), ing("milk", 155, "150 ml", True)],
     steps("Stir the yogurt, chia and milk together in a container.", "Chill at least 2 hours (or overnight).", "Weigh out a third per serving."),
     (308, 26, None)),
    ("Chicken sweet potato bowl", 1, ["lunch", "dinner", "high-protein", "batch"],
     [ing("chicken breast", 200, "200 g raw"), ing("sweet potato", 250), ing("frozen broccoli", 140), ing("oil", 13.5, "1 tbsp", True),
      ing("sauce", None, "gochujang + soy + honey, or oyster + soy")],
     steps("Cube the sweet potato and roast at 220 °C (425 °F) for 25 minutes.", "Cook the chicken in the oil on medium-high, 6-7 minutes a side, until 74 °C inside.",
           "Steam or microwave the broccoli 4 minutes.", "Slice the chicken, add the sauce, serve over the potato and broccoli."),
     (640, 53, 2.65)),
    ("Chicken bean chili", 1, ["dinner", "high-protein", "batch"],
     [ing("chicken breast", 150, "150 g raw"), ing("kidney beans, drained", 120, "1/2 can"), ing("canned tomatoes", 120), ing("onion", 55, "1/2 onion", True),
      ing("spices", None, "chili powder, cumin"), ing("oil", 4.5, "1 tsp", True), ing("tortilla", 45, "1 tortilla", True), ing("mozzarella", 20)],
     steps("Soften the onion in the oil on medium, 5 minutes.", "Add the diced chicken and brown it, 5 minutes.", "Add beans, tomatoes and spices; simmer 20 minutes until thick.",
           "Serve with the tortilla and mozzarella."),
     (615, 53, 2.45)),
    ("Chicken broccoli fritters", 4, ["batch", "high-protein"],
     [ing("chicken breast, minced"), ing("broccoli, chopped"), ing("eggs"), ing("mozzarella")],
     steps("Mix everything into a thick batter.", "Fry spoonfuls in a little oil on medium, 3-4 minutes a side, until cooked through."),
     None),
    ("Ground beef burger bowl with sweet potato fries", 2, ["dinner", "high-protein"],
     [ing("ground beef"), ing("sweet potato"), ing("lettuce"), ing("pickles"), ing("burger sauce")],
     steps("Cut the sweet potato into fries and bake at 220 °C (425 °F) for 25-30 minutes.", "Brown the beef in a hot pan, 8 minutes, breaking it up.", "Serve over lettuce with the fries, pickles and sauce."),
     None),
    ("Chicken tortilla wraps", 2, ["lunch", "high-protein", "quick"],
     [ing("chicken breast"), ing("tortillas"), ing("mozzarella"), ing("salsa"), ing("lettuce")],
     steps("Cook and slice the chicken.", "Fill the tortillas with chicken, cheese, salsa and lettuce; toast in a dry pan 1-2 minutes a side."),
     None),
    ("Egg muffins", 6, ["breakfast", "batch", "high-protein"],
     [ing("eggs"), ing("liquid egg whites"), ing("spinach"), ing("mozzarella")],
     steps("Whisk eggs and egg whites; add spinach and cheese.", "Pour into a greased muffin tin and bake at 180 °C (350 °F) for 20 minutes until set."),
     None),
    ("Egg white spinach mozzarella scramble", 1, ["breakfast", "high-protein", "quick"],
     [ing("liquid egg whites"), ing("spinach"), ing("mozzarella")],
     steps("Wilt the spinach in a non-stick pan on medium.", "Add the egg whites and stir until set; top with mozzarella."),
     None),
    ("Lean \"fix protein\" dinner", 1, ["dinner", "high-protein", "quick"],
     [ing("chicken breast", 250, "250 g raw"), ing("liquid egg whites", 175, "150-200 g", True), ing("whey", 39, "1-1.5 scoops", True)],
     steps("Cook the chicken on medium-high, 6-7 minutes a side.", "Scramble the egg whites.", "Have the whey shake on the side. For event days with free food."),
     None),
]


def lit(v):
    if v is None:
        return "null"
    return "'" + str(v).replace("'", "''") + "'"


print("begin;")
print(f"""create temp table _who as
  select u.id as user_id, hm.household_id from auth.users u join public.household_members hm on hm.user_id = u.id
  where lower(u.email) = {lit(email)};""")
for title, serv, tags, ings, st, ps in R:
    per = {"currency": "USD", "kcal": None, "protein_g": None, "cost": None}
    if ps:
        per.update({"kcal": ps[0], "protein_g": ps[1], "cost": ps[2]})
    tag_arr = "array[" + ",".join(lit(t) for t in tags) + "]::text[]"
    print(f"""insert into public.recipes (household_id, added_by, title, source_type, servings, tags, ingredients, steps, per_serving, changes)
select household_id, user_id, {lit(title)}, 'seed', {serv}, {tag_arr}, {lit(json.dumps(ings))}::jsonb, {lit(json.dumps(st))}::jsonb, {lit(json.dumps(per))}::jsonb,
  '["From the blueprint Cooking section (Nov 15)."]'::jsonb
from _who where not exists (select 1 from public.recipes r where r.household_id = _who.household_id and r.title = {lit(title)} and r.source_type = 'seed');""")
print("select count(*) as seed_recipes from public.recipes r join _who on r.household_id = _who.household_id where r.source_type = 'seed';")
print("commit;")
