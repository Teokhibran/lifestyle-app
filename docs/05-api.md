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
