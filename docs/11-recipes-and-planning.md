# 11 Recipes and meal planning (v2)

**Shared vs personal.** The cookbook, cook batches, leftovers, pantry items and the grocery list belong to the **household** (one kitchen, one budget). Each person has their **own plan board** (different targets), and "Ate it" logs to the person who tapped it.

**Cost rule (Teo, Nov 29): stay on Haiku under the $3/month cap.** So everything that can be plain code is plain code. Claude (Haiku) is used only to read recipes that aren't machine-readable, estimate nutrition for unknown ingredients, and write new recipe ideas. Web search stays off. At the cap, recipes can still be added (machine-readable links and manual entry; numbers marked "pending" and filled once the month resets), and the planner keeps working because it's code.

## Recipe library ("Cookbook")
Each recipe: title, photo, source type + URL (always kept), servings, prep/cook minutes, tags (breakfast, batch, high-protein, cheap, quick, no-cook, one-pan...), ingredients (name, grams, text as written, price estimate, approx flag), steps (with timers), nutrition per serving (row-schema nutrient keys + cost), "changed for your rules" notes, rating (1-5, per person), times cooked, added by.

### Ways to add a recipe (cheapest first)
| Input | How | Claude? |
|---|---|---|
| **Link with recipe data** (most recipe sites) | Fetch the page, parse schema.org `Recipe` JSON-LD | Only for ingredients not matched to saved foods (nutrition), one small call |
| **Link without recipe data** (blogs) | Fetch, strip to readable text (≤ 8k chars) | One call: extract + nutrition |
| **YouTube** | Title, description, thumbnail, transcript (`youtube-transcript`) | One call on description + transcript (≤ 8k chars) |
| **TikTok / Instagram** | oEmbed caption + thumbnail | One call on the caption. No ingredients in it → app asks for a screen recording or screenshots |
| **Video file** (screen recording, saved reel) | Phone picks ≤ 8 frames (HTML video + canvas), ≤ 768 px JPEG | One call with the frames |
| **Photo** (cookbook page, screenshot) | Resized like receipts | One call |
| **Ask** ("cheap high-protein breakfast, no eggs, 5 min") | Cookbook + rules as context | One call → 3 drafts |
| **Manual** | Form | No |
| **From a log** | "Save as recipe" on a home-cooked meal row | No (numbers from the row) |

Rough cost on Haiku: a few tenths of a cent per import; ~1 cent for a video. Each call goes through the existing usage tracking and cap.

### Adapting to the person's rules
- **Code first**: a small rules table in `lib/recipes/rules.ts` built from each person's blueprint "rules" section and settings: pork items (pork, bacon, ham, sausage, pepperoni, lard, chorizo...) → flagged with a suggested swap (chicken/turkey/beef version); rice → 250 g sweet potato or 1 tortilla + 20 g mozzarella (Teo's rule); cups/spoons/pieces → grams with a lookup table (`lib/recipes/units.ts`), marked approx.
- The recipe belongs to the household, so rule flags are shown **per person** ("Teo: rice → sweet potato"). Swaps are applied when the person plans or cooks it, not by rewriting the shared recipe, unless they tap "Save my version".
- Nutrition: ingredients matched to saved foods (name/aliases) use those numbers; the rest go to Haiku in one batch. Server sums per serving and flags a mismatch > 15% with what the source states.
- Preview card lists every change. Save → +15 XP.

### Getting links in from the iPhone
iOS doesn't let home-screen web apps appear in the Share sheet:
1. **Paste**: Cookbook → + → Paste link (offers the clipboard link).
2. **Shortcut** "Save to Lifestyle" (setup in 09): Share sheet → opens `/api/import-share?url=…` → redirects to the import screen.
Videos saved to Photos: Cookbook → + → Video.

### Cooking mode
Recipe → Cook: big text, one step per screen, timers, ingredients scaled to the planned portions, screen kept awake (Wake Lock API). Finish → "How many portions?" → portions go to **Leftovers** → XP (CHEF) for the person cooking.

### Seed recipes
From Teo's blueprint "Cooking" section: egg scramble breakfast, whey mung bean bowl, chia Greek yogurt pudding, chicken sweet potato bowl, chicken bean chili, chicken broccoli fritters, ground beef burger bowl with sweet potato fries, chicken tortilla wraps, egg muffins, egg white spinach mozzarella scramble, lean "fix protein" dinner. Use the grams, kcal, protein and cost already in the blueprint (no Claude). Add a seed script `scripts/seed-recipes.py` like the other seeds.

## Leftovers and pantry (household)
- **Leftovers**: cooked portions with a cooked date; "Ate it" by either person takes one off. Orange at day 3, red at day 4.
- **Pantry items** (light): names with a state full / some / low / gone, from ticked grocery items, receipts' line items (when Claude already read them) and the Saturday stock check. No exact counts.
- This sits next to the existing **money** view of food at home (`household_pantry()`, Today). Both stay.

## Plan board (per person)
7 days (Sun-Sat) × Breakfast, Lunch, Dinner, Snack. The top shows that person's planned kcal/protein per day vs their targets and the **household** grocery cost vs the shared budget, updating live.

### Filling it
- **Pick**: tap an empty slot → Cookbook picker: search, tags, sorted by **fits today** (closes that day's kcal/protein gap, uses leftovers, cheap, rating). Drag on desktop; tap-to-place on phone.
- **Batch**: a 4-portion recipe can go on 4 slots at once (linked, one cook day: Sunday or Wednesday by default). Portions can be split between the two people's boards (one batch, slots on both).
- **Fixed cards**: "Free food" (campus lunch Mon-Thu, events) with an estimate; "Eat out" ("Halal Guys, 1/3 order") with cost.
- **Fill my week (code, no Claude)**: `lib/plan/fill.ts`. For each open, unlocked slot, in day order: use leftovers and pantry-heavy recipes first, then favourites (rating ≥ 4), then others; choose the recipe and servings (0.5-2) that best moves the day toward kcal range and protein target; prefer recipes that can batch for 2-4 slots on the cook days; avoid the same dinner 3 days running unless it's a batch; event/free-food days get a lean protein dinner. Then check household groceries against the budget and swap the costliest non-locked recipe for a cheaper one if over. Deterministic and unit-tested; "Reshuffle" uses a different seed.
- **Something new**: one Haiku call returns 3 recipe drafts that fit the gap and rules; kept ones are saved to the cookbook.
- **Suggest for this slot**: code ranking (top 3 from the cookbook); "New idea" button makes the Haiku call.

### Plan → groceries (household)
`lib/plan/groceries.ts`: sum ingredient grams of all planned portions on **both** boards for the week, minus pantry (full/some) and leftovers, grouped by store, priced from the price list (blueprint stores/prices section + saved foods + past receipts), rounded to known pack sizes. Total vs household budget; over budget → "Cheaper swaps" (code: cheaper recipe with similar protein for the most expensive slots). Either person can tick items in the store; ticked → pantry. Receipt photo still logs the spend (existing flow).
This replaces the Claude-written grocery list in `plans.groceries` for new weeks; old weeks keep theirs.

### Plan → log
- **Ate it**: logs the recipe's per-serving numbers × servings as a `source = home` row for the person who tapped, cost = portion cost (existing rule), no Claude call, takes a leftover portion, XP.
- **Ate it, but…**: opens the Log with the meal prefilled for Claude to adjust.
- Unplanned food still goes through the Log.

### Start week (updated)
Existing flow (stock check → plan) stays in the Log, but its save goes to the board: stock marks update pantry/leftovers → **Fill my week** runs (code) → the person adjusts the board → **Lock week** → household grocery list. The training part of `plans.training` stays as it is. The Claude call in Start week is then only the stock check reading (photo/list), so it gets cheaper.
