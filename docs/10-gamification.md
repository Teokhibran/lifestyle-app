# 10 Gamification (v2)

The app should feel like a game you play with your own life, not a log book. Every useful action (log a meal, hit protein, lift, cook, stay on budget) gives visible progress right away.

**Two players, one home.** Teo and his wife each have their own level, XP, stats, streaks, quests, coins and badges. The **weekly boss** and the **reward shop** belong to the household (decided by Teo, Nov 29). Neither person ever sees the other's food rows, weight or nutrients through the game (same privacy rule as `household_spend()`): the partner shows only as name, level, title, streak counts and their boss damage.

## Rules for the game (so it helps, not hurts)
- Reward **actions people control**: logging, hitting protein, training, cooking, weighing in, staying on budget. Weight change is a slow result, not a daily score.
- Calories: reward landing **in a range** around each person's own target: from `target − 150` to `target + 100`. Never give XP for going far under. **Floor** = `max(1,200, target − 400)` kcal (Teo: 1,500): a day under the floor gets no calorie XP and a plain note.
- Weight loss: milestone rewards only when the **weekly average** drops, and no bonus for losing faster than `settings.max_loss_kg_week` (default 0.7 kg; set per person).
- Rest days in each person's schedule never break a streak.
- Missing a day costs a streak, not XP already earned. No punishments, no "you failed" screens.
- Every number comes from data the app already has. No manual "mark as done" for things the app can check itself.
- XP, coins, streaks and quests are written only by server code (`lib/game/*`), never by Claude or the client.

## Core loop
Log or do something → instant XP pop and ring fill → quest ticks off → day closes with a short Day report → Saturday Wrap shows the household boss result.

## Character (per person)
- **Name + title** ("Teo · Iron Apprentice"), level, XP bar to next level, coins.
- **Avatar**: simple flat SVG character (6 presets, colour picker). Gear unlocks with levels (headband, belt, gloves, cape).
- **Stats** (0-100, recalculated nightly from the last 28 days):
  | Stat | From |
  |---|---|
  | STR | Best sets on main lifts vs their first logged value; PRs push it up |
  | END | Average steps (when logged) and cardio minutes vs 6k steps |
  | NUT | % of days in kcal range and at protein target |
  | DIS | % of days with all meals logged + weekly weigh-in done |
  | CHEF | Home-cooked share + recipes cooked |
  | GOLD | Household weeks under budget, % of budget left (same value for both) |
- Shown as a hex chart on Profile. Tapping a stat shows what moves it.

## XP table (defaults; editable in Settings → Game, per person)
| Action | XP | Daily cap |
|---|---|---|
| Log a meal | 10 | 50 |
| All meals of the day logged (day closed) | 30 | 30 |
| Protein target hit | 40 | 40 |
| Kcal in range | 40 | 40 |
| Fiber target hit | 15 | 15 |
| Weigh-in | 15 | 15 |
| Planned workout logged | 80 | 80 |
| New PR on a lift | 50 each | 150 |
| Progression earned (all sets at top of range) | 20 each | 100 |
| Steps ≥ 6k / ≥ 8k | 15 / 25 | 25 |
| Cook a recipe from the plan | 40 | 80 |
| "Ate it" on a planned meal | 10 | 40 |
| Save a new recipe | 15 | 45 |
| Grocery receipt logged | 15 | 15 |
| Week planned and locked | 60 | weekly |
| Custom habit done | set per habit | set per habit |

Level curve: XP to reach level n = `round(250 * n^1.5)` cumulative (L10 ≈ 7,900 XP). A full gym day earns ~300 XP, a rest day ~200, so level 10 takes about 5 weeks. Titles every 5 levels: Rookie → Apprentice → Regular → Athlete → Veteran → Elite → Legend. Game state starts at level 1 for both; no back-dated XP from older data (streaks may be computed from existing rows).

## Streaks (per person)
- **Log**: days with breakfast, lunch and dinner logged (or marked "skipped meal").
- **Protein**: days at protein target.
- **Training**: planned sessions done in a row (rest days don't count against it; a moved session counts if done that week).
- **Shield**: one free miss per week per streak, earned by a full week of logging.
- Flame icon with the count on Home; milestone animation at 7, 14, 30, 60, 100.

## Daily quests (per person)
Three each morning (created when the person first opens the app that day, or by the nightly job), weighted toward what's lagging this week:
"Hit {protein} g protein" · "Stay in range ({low}-{high} kcal)" · "Finish {session}" (training days) · "Walk 6k steps" · "Cook {recipe}" (cook days) · "Free-food day: meat first, no pastries" (days with a free-food slot) · "Weigh in" (weigh-in day) · custom habits.
All three done → **chest**: +50 XP, +10 coins.

## Weekly boss (household, Sun-Sat)
One boss per household per week, HP bar on both Homes. Five attacks, 20% of HP each, filled by **both** people:
| Attack | Full damage when |
|---|---|
| Training | Sessions done ÷ sessions planned, both people summed |
| Protein | Protein days ÷ (5 × members) |
| Calories | In-range days ÷ (5 × members) |
| Budget | Household spend ≤ `households.weekly_budget` (partial: % of budget left, if over then 0) |
| Data | Weigh-ins done + full-log days ÷ (target × members): 1 weigh-in + 6 full-log days each |
The Boss card shows each attack's bar and, under it, each person's share as a count ("Teo 3 · Partner 2 sessions"). Never weights or food.
Boss names rotate ("The Pastry Golem", "Budget Hydra", "Sofa Lich"...). Win = ≥ 80% damage by Saturday's wrap (or the nightly job after Saturday): each member gets +200 XP and +40 coins and one avatar item; a loss still gives XP for damage dealt (damage% × 150).

## Coins and the reward shop (household)
- Coins are per person, earned from quests, chests, bosses and achievements.
- The **shop** is shared: either person adds real-life rewards with a coin price ("Halal Guys night — 300", "Movie night — 200", "New gym shirt — 800", "Sleep-in Sunday — 150").
- Buying uses the buyer's coins; purchases show in a shared history ("Teo bought Movie night"). Food bought as a reward is still logged as food.

## Achievements (per person)
Starter set (seed table, global): First Blood (first meal logged) · Iron Will (7-day log streak) · Protein Pro (14 protein days) · Leg Day Survivor (4 weeks with every legs/lower session) · Chef (10 recipes cooked) · Recipe Hunter (10 recipes saved) · Video Chef (recipe from a video) · Budget Boss (4 household weeks under budget) · PR Machine (10 PRs) · Bench 100 / 135 / 185 lb · Pull-up unassisted · −1 / −3 / −5 kg weekly average · Goal weight · Explorer (trained in 3 cities) · Team Kill (5 bosses beaten together).
Locked badges show as silhouettes with a hint.

## Custom habits (per person)
Settings → Habits: name, icon, schedule (daily / days of week / x per week), XP, which stat it feeds, check type (tap, or a number like minutes). They appear as quests and on Home. Examples: read 20 min, guitar 15 min, case practice, journaling.

## Feedback moments
- XP pop (+40) floating from the button; rings fill with a short spring.
- Level up: full-screen burst, new title, item unlocked. Max once per day; extra level-ups queue.
- PR: gold flash on the lift row in Train.
- Day report at first open of the next day: XP earned, quests, rings, one plain line ("Protein short by 18 g; add whey to dinner tomorrow").
- Reminders (existing push setup) can mention the game: the 20:30 food reminder adds "Protein quest 70%". No new reminder kinds needed.
- Sounds off by default; respect `prefers-reduced-motion`.

## Honesty
Claude's replies keep the plain rules from 04: say it straight when protein, budget or training is off. The game adds rewards; it never hides bad weeks.

## Data and jobs
Tables in 03 (v2). Awards: `lib/game/award.ts` is called from the same server code that writes entries, workouts, recipes, plan slots and grocery rows, with an idempotency key `(user, kind, ref_id, date)` so a retry or an outbox resend never pays twice.
Nightly close: a new route `/api/cron/game` called **hourly** by the existing pg_cron setup (add it to `scripts/setup-reminder-cron.sh`, same Vault secret). For each person whose local time is 03:00-03:59 and whose previous day isn't closed: close quests, update streaks, recompute stats, write the Day report, update the boss damage. On Sunday's run, settle last week's boss if Wrap didn't.
