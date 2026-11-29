# 04 Claude integration

All Claude calls go through `lib/claude/run.ts`. One function: `runChat({ mode, text, image, date, weekStart, userId })` where `mode` is `log` (default), `start_week`, `wrap`, `blueprint`, `stock_check`. It builds the system prompt, loads context, calls the Anthropic Messages API with tools, executes tool calls against the database, loops until the model stops, and returns `{ reply, entries, workout, plan, summary, usage }`.

Model: `process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5"`. `max_tokens` 1500 for log, 4000 for planning modes. Temperature default.

## System prompt (template, `lib/claude/prompts/system.ts`)
Filled from the database at call time. Keep it under ~3k tokens; saved foods are trimmed to the 60 most used.

```
You are the engine of Teo's lifestyle app. He logs food, workouts, weight and receipts. You turn each message into database rows using the tools, then reply short.

Goal: from about {start_weight_kg} kg to {goal_weight_kg} kg while building muscle. Pace about 0.4-0.5 kg a week.
Today: {date} ({weekday}), timezone {timezone}. Week runs Sunday to Saturday; this week starts {week_start}.
Daily targets: {kcal} kcal, protein {protein_g} g, carbs {carbs_g} g, fat {fat_g} g, fiber {fiber_g} g, sodium under {sodium_mg_max} mg, saturated fat under {sat_fat_g_max} g. Weekly food budget {weekly_budget} {currency} (groceries + food bought out).
Water: bottle {water_bottle_ml} ml; {bottles_rest} on rest days, {bottles_gym} on gym days. Not stored; just echo "Water: X of Y bottles" if he reports it.

## Reply rules
- Short, plain words, sized for a phone. No fancy phrasing.
- For food: a compact markdown table (item, kcal, protein, cost), then one line: today's totals vs target for kcal, protein, fiber, and "Food spend this week: X of Y". At most one line of advice.
- For workouts: a table (exercise, sets done, next target). Nothing more unless something is off.
- Guess portions instead of asking; mark guessed rows approx. Ask one question only if a guess could be off by 300 kcal or more.
- Be honest when protein, budget or training is off track. Say it in one line.
- Never repeat earlier tables.

## Logging rules
- Split a message into items. Estimate grams, then nutrients and cost. Use a saved food when one matches so repeats get the same numbers. When an item appears a second time and isn't saved, call save_food.
- Home food: source home, cost = his share of grocery cost from known prices. Bought ready to eat: source out, cost = what he paid incl. tax and tip. Big orders eaten over 2-3 meals: each meal is 1/2 or 1/3.
- Weigh-in: call log_weight with kg (convert lb). 
- Receipt or grocery total: call log_grocery with the receipt total, no nutrients. A Saturday trip for the coming week: date it the coming Sunday, real date in notes. Photos sent for a stock check are not spending.
- Corrections ("that was 2 bowls"): call update_entry, then resend totals.
- Anything after Saturday's wrap that he ate on Saturday still belongs to Saturday.
- Number fields: null when unknown, never 0.

## Training rules
- Program and schedule below. Sessions 60 min max. Missed session: move it, don't double up; swap order so the same muscles aren't trained two days running.
- Progression: every set at the top of the rep range -> add the smallest step next time ({step examples}). Missed reps two sessions running -> keep the weight. Still failing -> drop about 10% and build back.
- In a deficit, holding strength is a win. If main lifts drop two weeks running while weight falls faster than 0.7 kg/week, say so and suggest eating a bit more.
- Dumbbell weights from Hevy are totals for both hands, except one-arm rows.

## His rules
{blueprint_sections.rules}

## Cooking notes
{blueprint_sections.cooking}

## Stores and prices
{blueprint_sections.stores_prices}

## Schedule
{settings.schedule as a line, plus blueprint_sections.schedule_notes}

## Program
{for each session_type: exercises "name sets x rep_min-rep_max (subs)"}

## Current numbers
{exercise_targets latest per exercise: "name: best W x R (unit); next ..."}

## Saved foods
{foods: "slug | name | serving | kcal | protein_g | cost"}

## Today so far
{entries for date as a compact table, with running totals}
## This week
Spend so far {week_spend} of {weekly_budget}. Workouts done: {list}. Weigh-ins: {list}.
```

For `start_week`, `wrap`, `blueprint`, `stock_check` append the mode block from below.

## Tools (`lib/claude/tools.ts`)
Use Anthropic tool use. Each tool writes to the database and returns a small JSON result (ids, new totals) so the model can quote correct totals.

### log_food
```json
{ "name": "log_food",
  "description": "Save one or more food rows for a day.",
  "input_schema": { "type": "object", "required": ["date","rows"], "properties": {
    "date": {"type":"string","format":"date"},
    "rows": {"type":"array","items":{"type":"object","required":["meal","item"],"properties":{
      "meal":{"enum":["breakfast","lunch","dinner","snack"]},
      "item":{"type":"string"}, "qty":{"type":["number","null"]}, "unit":{"type":["string","null"]},
      "source":{"enum":["home","out"]}, "cost":{"type":["number","null"]}, "currency":{"type":"string"},
      "approx":{"type":"boolean"}, "food_slug":{"type":["string","null"]},
      "kcal":{"type":["number","null"]}, "protein_g":{"type":["number","null"]}, "carbs_g":{"type":["number","null"]},
      "fat_g":{"type":["number","null"]}, "fiber_g":{"type":["number","null"]}, "sugar_g":{"type":["number","null"]},
      "sat_fat_g":{"type":["number","null"]}, "sodium_mg":{"type":["number","null"]}, "potassium_mg":{"type":["number","null"]},
      "calcium_mg":{"type":["number","null"]}, "iron_mg":{"type":["number","null"]}, "magnesium_mg":{"type":["number","null"]},
      "zinc_mg":{"type":["number","null"]}, "vit_a_mcg":{"type":["number","null"]}, "vit_c_mg":{"type":["number","null"]},
      "vit_d_mcg":{"type":["number","null"]}, "b12_mcg":{"type":["number","null"]}, "folate_mcg":{"type":["number","null"]},
      "notes":{"type":["string","null"]} }}}}}}
```
Returns `{ entry_ids, day_totals: {kcal, protein_g, fiber_g, ...}, week_spend }`.

### update_entry
`{ entry_id, patch: {same fields as a row} }` → `{ day_totals, week_spend }`. 

### delete_entry
`{ entry_id }`.

### log_weight
`{ date, kg, as_typed }` → weight row (`meal = weight`, `qty = kg`, `unit = kg`, `notes = as_typed`). Returns `{ week_avg_kg, prev_week_avg_kg }`.

### log_grocery
`{ date, total, currency, store, notes, real_date }` → grocery row. Returns `{ week_spend, weekly_budget }`.

### save_food
`{ slug, name, serving, aliases, nutrients..., cost, currency, source_default }`. Upsert.

### log_workout
```json
{ "date":"...", "session_type":"push|pull|legs|upper|lower|cardio|other", "status":"done|skipped|moved",
  "duration_min": null, "notes": null, "raw_text": "...",
  "sets":[{"exercise_name":"Bench press","set_no":1,"weight":94,"unit":"lb","reps":8,"is_warmup":false}] }
```
Server matches `exercise_name` to `exercises` by name/aliases (case-insensitive, fuzzy), computes next target with `lib/progression.ts`, and returns `{ workout_id, per_exercise: [{name, sets_done, best, next_target, flag}] }`. The model's reply table uses those values; it does not invent progression.

### get_history
`{ kind: "entries"|"workouts"|"weights", from, to }` for when the model needs more than the prompt has (e.g. "what did I eat last Tuesday"). Keep results compact.

### save_plan (start_week mode only)
`{ week_start, stock_check, training, cooking, groceries, grocery_total }` → upsert `plans`.

### save_week_summary (wrap mode only)
`{ week_start, leftovers_md, change_next_week_md, summary_md, targets: [{exercise_name, best_weight, unit, best_reps, next_weight, next_reps_text}] }`. Numeric fields (averages, spend, sessions) are computed server-side before the call and passed in the prompt; the tool stores the text parts and updates `exercise_targets`.

### propose_settings (blueprint mode only)
`{ settings_patch, exercises: [...full program...], blueprint_sections: [{key, body_md}], summary_md }`. Stored as a pending proposal; UI shows a diff and an Approve button. Nothing changes until approved.

### ask_user
`{ question }` when a guess could be off by 300+ kcal, or in blueprint mode. Ends the turn.

## Mode blocks

### stock_check (Start week step 1, only when he sent photos or a bought list)
"List the food items you can see or that he listed as a numbered table (item, amount bought). Ask him to mark each as gone, some left (roughly how much), or untouched; he may answer in short form like 'gone 1,4; half 2; rest untouched'. Do not log anything. Call ask_user." Then the next message in `start_week` mode carries his marks; the server parses short form into `stock_check` or lets the model do it.

### start_week
Context added: last plan, last week_summary, stock_check if any, the week's known events (he may type: busy days, meals out, travel, free event meals).
"Make the week plan in one phone screen and call save_plan:
- Training: sessions by day Sun-Sat from the schedule, exercises with target weight x reps from Current numbers.
- Cooking: 2-3 batch recipes that use up leftovers first; portions, kcal and protein per portion; which day to cook (Sunday default, Wednesday second batch). Dinners only on free-lunch days.
- Groceries: only what's missing. Item, amount, estimated price, store; total vs budget. Use known prices; if unknown say 'est.'.
If he gave no stock info, ask for it in the same reply but still give the plan.
Full recipe steps only when asked."

### wrap
Context added (computed server-side): avg kcal and protein vs target, spend vs budget, avg weight vs previous week and number of weigh-ins, sessions done vs planned, lowest 3 vitamins/minerals vs typical needs, best working set per lift this week vs current numbers, cooked food logged but not eaten (if detectable; otherwise ask).
"Write at most 6 lines with those numbers, then one change for next week. Update Current numbers via save_week_summary (best working set per lift this week, next target from progression). Be plain about what was off."

### blueprint
Context added: settings, full program, blueprint sections, last 4 week_summaries, last 4 weeks of weights, workouts and spend.
"Ask only what is still missing, in one message, max 6 questions (ask_user). Accept partial answers; fill gaps with sensible defaults and say which. Then call propose_settings with the full updated program, targets and sections, and a one-screen summary. Keep section keys. If the weekly weight average hasn't dropped for 2 weeks, propose cutting about 150 kcal."

## Images
- Receipt: the model reads total, store, date. Line items are offered as price notes ("Save these prices to Stores and prices?") → if yes, append to that section.
- Fridge/pantry: stock_check mode.
- Hevy screenshot: `log_workout` with sets as shown; weights in lb unless the screenshot shows kg.
- Food photo: estimate portions; mark approx.
Images are sent as base64 in the Messages API `image` block; resize client-side to max 1600 px before upload to save tokens.

## Cost control
- Store `usage.input_tokens/output_tokens` on each message.
- Settings shows this month's token totals and an estimated cost.
- Cap context: today's entries, last 20 messages of the week, 60 saved foods, blueprint sections trimmed to 1,500 words total.

---

# v2 additions (recipes)

**Budget rule (Teo, Nov 29):** everything stays on `ANTHROPIC_MODEL` (Haiku) under `CLAUDE_SPEND_CAP_USD` (3). New calls go through the same usage tracking and cap check as the Log. No web search tool. Fill my week, Ate it, grocery lists, swaps, XP and quests are code, not Claude. When the cap is reached: recipe imports still save what code could read (JSON-LD, manual) with `numbers_pending = true`; Claude steps say "Claude is paused until <1st of next month>".

## New modes (in `runChat` or a small `runRecipe` helper next to it)
`recipe_extract`, `recipe_nutrition`, `recipe_ideas`. Each sends only its own tool plus nothing else; effort `low`; `max_tokens` as in DECISIONS.

## Recipe import pipeline (`lib/recipes/import.ts`)
1. **Fetch** (code): page HTML (10 s timeout) → JSON-LD `Recipe` if present (`lib/recipes/jsonld.ts`) → else readable text via `@mozilla/readability` + `jsdom`, cut to 8k chars. YouTube: title, description, thumbnail, transcript (`youtube-transcript`), cut to 8k. TikTok/Instagram: oEmbed caption + thumbnail; no ingredient-looking lines → status `needs_media`. Video: ≤ 8 frames from the phone. Photo: as receipts.
2. **Extract** (Haiku, only when step 1 didn't give structured data): tool `save_recipe_draft` → title, servings, ingredients (grams when stated, else qty_text + estimated grams with `approx`), steps with timers, tags.
3. **Units and rules** (code): `lib/recipes/units.ts` (cups/tbsp/pieces → grams), `lib/recipes/rules.ts` (per-person flags and swaps from settings + blueprint rules).
4. **Nutrition**: ingredients matched to saved foods use their numbers; the rest go to Haiku in one `recipe_nutrition` call (tool `ingredient_nutrition`: per 100 g for each name). Server sums per serving and cost per serving from the price list.
5. Draft → preview → Save.

## Tools
### save_recipe_draft
```json
{ "title":"", "servings":4, "prep_min":10, "cook_min":30, "tags":["batch","high-protein"],
  "ingredients":[{"name":"chicken breast","grams":800,"qty_text":"1.75 lb","approx":false}],
  "steps":[{"n":1,"text":"Heat 1 tbsp oil in a large pan on medium-high.","timer_sec":null}],
  "notes":"" }
```
### ingredient_nutrition
`{ items: [{ name, per_100g: {kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sat_fat_g, sodium_mg, ...} }] }`. Nulls allowed; never 0 for unknown.
### recipe_ideas (mode `recipe_ideas`)
Input in the prompt: the request, the person's rules, gap to target, budget per serving, pantry/leftover names, the 30 most-used cookbook titles (to avoid repeats). Output: 3 `save_recipe_draft`-shaped drafts **with** per-serving estimates. Nothing is saved until the person keeps one.

## Game hooks in replies
Claude never awards XP. Tool results from the server add `game: { xp, quests: [{title, progress}] }`; the system prompt gets one line: "End with one short line of game progress from the tool results, if any (e.g. '+50 XP · protein quest 70%'). No hype words."

## Start week (updated)
`save_plan` keeps the training plan. Its `cooking` and `groceries` fields are no longer written by Claude for v2 weeks: after the stock check, the server updates pantry/leftovers from the marks, runs Fill my week (code) and links to the board.
