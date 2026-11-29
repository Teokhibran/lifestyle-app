# 01 Product

## Goal
Help Teo go from about 78 kg to 72 kg while building muscle, with the least daily effort. He only sends what he ate, what he lifted, his weight and receipts. The app does the rest: estimates, totals, weekly plan, grocery list, budget.

## Who uses it
One person, on an iPhone, mostly in short bursts (after a meal, after the gym, at the store). Occasionally on a laptop.

## What changes vs the Claude project
| Today (Claude project) | App |
|---|---|
| One chat per week, "Week of ..." | One Log screen; the week is picked by date |
| Eats Tracker artifact + CSV sync | Database; CSV is export/import only |
| Lift numbers in blueprint.md | Workouts table, progression computed |
| `sync`, `continue week` | Gone |
| `start week`, `wrap`, `blueprint` commands | Buttons on the Plan screen (typing them still works) |
| Claude reads system.md/blueprint.md each chat | App builds the prompt from settings, blueprint sections and recent data |

## Screens (bottom tabs)
1. **Log** (home). Chat-style. Text box + camera button. Messages for the selected day/week. Each reply: compact table, totals vs target, one line of advice max. Tap a row to edit or delete.
2. **Today**. Totals vs target: kcal, protein, carbs, fat, fiber, sodium, sat fat, spend this week vs budget, water bottles if logged, weight if logged. List of today's rows grouped by meal. Quick-add from saved foods.
3. **Train**. This week's sessions (Sun-Sat) with planned/done state. Tap a session: exercises with target weight x reps from Current numbers, and a text box to log loosely ("bench 94x8,8,5; ohp 55x6,6"). Reply: table (exercise, sets done, next target). Current numbers page per lift with history.
4. **Plan**. Three buttons: Start week, Wrap, Blueprint. Shows the current week plan (training by day, cooking batches, grocery list with prices and total vs budget) and the last wrap summary. Grocery list items can be ticked off.
5. **Settings**. Targets, weekly budget, currency and rates, timezone, goal weight, height/age, program (sessions, exercises, rep ranges, substitutions), blueprint sections (free text: his rules, cooking notes, stores and prices), saved foods, CSV import/export, sign out.

## Core flows

### Log food
1. Types "2 eggs, 100 g egg whites, 2 toast, banana" (or sends a photo).
2. Server calls Claude with context (settings, today's rows, saved foods, blueprint rules). Claude returns rows via the `log_food` tool, marking guessed portions `approx = true`.
3. Rows saved. Reply shows table (item, kcal, protein, cost) and totals vs target (kcal, protein, fiber, spend). Asks a question only if a guess could be off by 300 kcal or more.
4. Correction ("that was 2 bowls") updates the row and re-sends totals.
5. Second time an item appears, Claude saves it to foods and reuses it.

### Weigh-in
"74.4 this morning" or "164 lb" → weight row (kg in `qty`, original unit in notes). Today screen shows it; Wrap uses weekly averages.

### Receipt / grocery trip
Photo or total → one grocery row with `cost` = receipt total, no nutrients. Reply adds "Food spend this week: $X of $Y." Saturday trips for the coming week are dated the coming Sunday with the real date in notes. Prices seen on receipts are offered to be saved into the stores/prices blueprint section.

### Food bought out
`source = out`, cost = what he paid including tax and tip. Big orders eaten over 2-3 meals: log each meal as 1/2 or 1/3.

### Log workout
Loose text or Hevy screenshot → `log_workout` tool → session + sets saved. Reply: table (exercise, sets done, next target). Progression rule: all sets at top of rep range → add the smallest step next time; missed reps two sessions running → hold; still failing → drop ~10%. In a deficit, holding strength counts as a win. Flag if main lifts drop two weeks running while weight falls faster than ~0.7 kg/week.

### Start week (Saturday)
1. Optional: he sends fridge/pantry photos or a list of what he bought. App lists items as a numbered table and asks him to mark gone / some left / untouched (short form like "gone 1,4; half 2; rest untouched"). Old receipts sent for this are not logged as spending.
2. Plan in one screen: Training (sessions by day, exercises, target weight x reps), Cooking (2-3 batch recipes using leftovers first, portions, kcal and protein per portion, cook day), Groceries (only what's missing: item, amount, estimated price, store, total vs budget).
3. Plan saved; grocery list becomes a checklist. Full recipe steps only on request (per recipe button).

### Wrap (Saturday)
Computes from the database: average kcal and protein vs target, spend vs budget, average weight vs the week before, sessions done vs planned, lowest vitamins/minerals; Claude writes leftover-food note and one change for next week; updates Current numbers (best working set per lift this week). Shows at most 6 lines. Offers CSV export of the week.

### Blueprint (every ~6 weeks, stalls, moves)
Shows settings, program and blueprint sections with the last 4 weeks of data as context. Claude asks only what is missing (max 6 questions in one message), then proposes updated targets, program and rules. He approves; settings and blueprint sections update.

## Non-goals (for now)
- No multi-user, no sharing, no social features.
- No barcode scanner or nutrition database lookups; Claude estimates like today.
- No native app store release.
- No automatic Hevy sync in v1 (text or screenshot is fine; API import is a later phase).

## Tone and reply rules (apply everywhere Claude speaks)
Short, plain words, phone-sized. No fancy phrasing. Table, then totals, then at most one line of advice. Guess portions and mark with "~" rather than asking. Be honest when protein, budget or training is off track.

---

# v2 (Nov 29): game, cookbook, plan board
The app should feel like a game, not a log book. For both people: each has a level, XP, stats, streaks, daily quests and badges; the weekly boss and the reward shop are shared by the household. A household cookbook fills from links, YouTube/TikTok/Instagram videos, photos and ideas, adapted to each person's rules. Each person plans their week on a board by picking recipes (or "Fill my week", which is code); one household grocery list comes out of both boards. "Ate it" logs a planned meal in one tap. Claude stays on Haiku under the $3 cap; everything that can be code is code.
Details: `10-gamification.md`, `11-recipes-and-planning.md`, `06-ui.md`, `mockup/`. Build order: v2 part of `08-build-plan.md`.
