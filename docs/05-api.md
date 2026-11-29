# 05 API (Next.js route handlers)

All routes require a session cookie (Supabase). Return JSON. Errors: `{ error: string }` with 4xx/5xx. Validate bodies with Zod.

| Method, path | Body | Returns | Notes |
|---|---|---|---|
| POST `/api/chat` | `{ text?, imagePath?, date, mode? }` | `{ reply, entries, workout, plan, summary, pending }` | Runs `runChat`. `mode` default `log`; `start_week`, `wrap`, `blueprint`, `stock_check`. `maxDuration = 60`. Rate limit 60/hour. |
| POST `/api/upload` | multipart image | `{ path }` | Stores in `receipts/{user}/{yyyy-mm}/{uuid}.jpg`. Client resizes to ≤1600 px first. |
| GET `/api/days/:date` | | `{ entries, totals, targets, weight, waterNote }` | Today screen. |
| GET `/api/weeks/:weekStart` | | `{ days: [{date, totals}], spend, budget, weights, workouts, plan, summary }` | Week view, Plan screen. |
| PATCH `/api/entries/:id` | row patch | `{ entry, totals }` | Manual edit from the table. |
| DELETE `/api/entries/:id` | | `{ totals }` | |
| POST `/api/entries` | `{ date, food_slug, meal, servings }` | `{ entry, totals }` | Quick-add from saved foods, no Claude call. |
| GET `/api/foods` · POST · PATCH `/:id` · DELETE `/:id` | | | Saved foods CRUD. |
| GET `/api/train/week/:weekStart` | | `{ days: [{date, planned, workout?}] , program }` | Train screen. |
| POST `/api/workouts` | `{ date, session_type, status, sets[] }` | `{ workout, per_exercise }` | Manual log without Claude (form). |
| PATCH `/api/workouts/:id` · DELETE | | | |
| GET `/api/exercises` · PATCH `/:id` · POST · DELETE | | | Program editor. |
| GET `/api/targets` | | latest per exercise + history | Current numbers page. |
| GET `/api/plan/:weekStart` · PATCH | `{ groceries }` | | Tick grocery items. |
| GET `/api/settings` · PATCH | | | |
| GET `/api/blueprint` · PATCH `/:key` | `{ body_md }` | | Sections editor. |
| GET `/api/blueprint/pending` · POST `/approve` · POST `/reject` | | | Blueprint proposal flow. |
| POST `/api/import/csv` | multipart csv | `{ inserted, updated, skipped, errors[] }` | Upsert by `legacy_id`; see 07. |
| GET `/api/export/csv?weekStart=` | | text/csv | File name `eats-week-<Sunday>.csv`, exact header from 03. |
| GET `/api/usage` | | `{ month: {tokens_in, tokens_out, est_cost} }` | |

## Server helpers (`lib/`)
- `dates.ts`: `todayIn(tz)`, `weekStart(date)`, `weekDays(weekStart)`, `weekdayKey(date)`.
- `totals.ts`: `dayTotals(entries)`, `weekSpend(entries, rates, base)`, `weekWeightAvg(entries)`.
- `progression.ts`: `nextTarget(exercise, setsThisSession, previousSessions)` → `{ next_weight, next_reps_text, flag }` implementing the rules in 04.
- `csv.ts`: `toCsv(entries)`, `parseCsv(text)` with the fixed header; handles `~` prefix.
- `claude/run.ts`: the tool loop; `claude/context.ts`: loads and trims context; `claude/prompts/*.ts`.

## Tests (Vitest)
- `weekStart` for every weekday, across month and year ends, and in `America/Chicago` vs `Europe/Madrid` around DST.
- `dayTotals` ignores grocery and weight rows; nulls don't become 0.
- `weekSpend` includes grocery rows and `source = out` food, converts currencies.
- `progression`: top-of-range → add step; two misses → hold; third → drop 10%.
- `csv` round-trip equals input.

---

# v2 additions
All behind the existing session + allow-list checks. Household routes resolve `my_household_id()` on the server.

| Method, path | Body | Returns | Notes |
|---|---|---|---|
| POST `/api/recipes/import` | `{ url? , imagePaths?: string[], text? }` | `{ importId }` | Starts the job; frames are uploaded first via `/api/upload` (new folder `recipes/`). |
| GET `/api/recipes/import/:id` | | `{ status, stepText, draft?, error? }` | Poll every 1.5 s. |
| GET `/api/recipes?q=&tags=&sort=fits|rating|recent&date=` · POST · PATCH `/:id` · DELETE `/:id` | | | Household cookbook. `sort=fits` needs `date` (uses that person's gap). |
| PUT `/api/recipes/:id/rating` | `{ rating?, is_favourite?, my_version? }` | | Personal. |
| POST `/api/recipes/ideas` | `{ text, date? }` | `{ drafts[] }` | Haiku. |
| POST `/api/recipes/:id/cooked` | `{ portions_made, batch_id? }` | `{ leftovers, game }` | |
| GET `/api/board/:weekStart` | | `{ slots, batches, dayTotals, grocery, budget }` | Personal board + household grocery. |
| POST `/api/board/slots` · PATCH/DELETE `/api/board/slots/:id` | slot fields | `{ slot, dayTotals, grocery }` | |
| POST `/api/board/:weekStart/fill` | `{ reshuffleSeed? }` | `{ slots, batches, dayTotals, grocery }` | Code only. |
| GET `/api/board/slots/:id/suggest` | | `{ options[] }` | Code ranking. |
| POST `/api/board/slots/:id/eaten` | `{ servings?, adjustText? }` | `{ entry, totals, game }` | No Claude unless `adjustText` (then it forwards to `/api/chat`). |
| POST `/api/board/:weekStart/lock` | | `{ grocery, game }` | |
| GET/PATCH `/api/grocery/:weekStart` | items | | Household. Ticks → pantry. |
| POST `/api/grocery/:weekStart/swaps` | | `{ swaps[] }` | Code. |
| GET/PATCH `/api/pantry` · GET/PATCH `/api/leftovers` | | | Household. |
| GET `/api/game` | | `{ me: {state, streaks, quests, dayReport?}, boss, partner? }` | Home in one call; `partner` from `household_players()` if they allow it. |
| GET `/api/game/achievements` · GET/PATCH `/api/game/config` | | | |
| GET/POST/PATCH `/api/shop` · POST `/api/shop/:id/buy` | | `{ coins }` | Household items, personal coins. |
| GET/POST/PATCH `/api/habits` · POST `/api/habits/:id/log` | `{ date, value? }` | `{ game }` | |
| POST `/api/cron/game` | | | Hourly from pg_cron (Bearer secret, like `/api/cron/reminders`); closes each person's day at ~03:00 local. |
| GET `/api/import-share?url=` | | redirect `/cookbook/import?url=` | iOS Shortcut target. |

New `lib/` modules (with tests): `lib/game/{award,levels,quests,streaks,stats,boss,achievements}.ts`, `lib/recipes/{import,jsonld,youtube,oembed,units,rules,nutrition}.ts`, `lib/plan/{fill,groceries,leftovers,swaps}.ts`.

Tests to add: level curve; XP caps and dedupe (same event twice = one award, outbox resend included); calorie floor per person; streaks with rest days and shields; quest completion; boss damage from a sample household week (two members, one over budget); JSON-LD parsing on 3 saved HTML fixtures; units table; pork/rice rules; Fill my week hits range ± protein on a fixture cookbook and is deterministic per seed; grocery aggregation across two boards minus pantry; Ate it totals.
