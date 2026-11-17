# 07 Migration from the Claude project

## What moves where
| From | To |
|---|---|
| Eats Tracker `days` docs / weekly CSVs | `entries` via CSV import |
| Eats Tracker `foods` | `foods` via a one-off JSON or CSV import |
| Eats Tracker `settings/main` | `settings` row (seeded by hand in the app, 2 minutes) |
| blueprint.md: Goal and targets | `settings` numbers + `blueprint_sections.goal_notes` (the calorie math, scale note, water) |
| blueprint.md: Schedule and gyms | `settings.schedule` + `blueprint_sections.schedule_notes` (gyms, classes, free food days, moves) |
| blueprint.md: Training program | `exercises` rows (seed SQL below) |
| blueprint.md: Current numbers | `exercise_targets` rows (seed) |
| blueprint.md: Cooking | `blueprint_sections.cooking` |
| blueprint.md: Stores and budget | `blueprint_sections.stores_prices` + `settings.weekly_budget` |
| blueprint.md: His rules | `blueprint_sections.rules` |
| blueprint.md: Last week | `week_summaries` (one row for the last week) + `blueprint_sections.last_week` |
| system.md / eats-workflow.md | Already encoded in the system prompt (04). Nothing to import. |

## Steps
1. In the current Claude week chat, send `sync` to get every week's CSV (`eats-week-<Sunday>.csv`). Or export from the tracker's Import/Export tab.
2. Settings → Data → Import CSV, one file at a time. Import rules:
   - Upsert by `legacy_id` (the CSV `id` column); re-importing a week is safe.
   - `~` prefix on `item` → `approx = true`, prefix removed.
   - Empty cells → `null`. `0` stays 0 only if the cell literally says 0.
   - Rows with `meal = grocery` → `source = grocery`; `meal = weight` → `qty` in kg, `source = null`.
   - Report counts and the first 10 errors.
3. Saved foods: ask Claude in the project chat to output the `foods` collection as JSON (array of docs). Import via Settings → Saved foods → Import JSON (maps keys 1:1; `doc_id` → `slug`).
4. Settings: type targets (1,900 kcal, 140 g protein, 210 carbs, 55 fat, 30 fiber, 2,300 mg sodium, 23 g sat fat), budget 60 USD, timezone America/Chicago, goal 72 kg, height 173, birth year, water 890 ml / 3 / 4, schedule.
5. Program and current numbers: run the seed migration below (Claude Code should generate it from the blueprint text pasted into `docs/seed/blueprint-2026-11-15.md`; keep that file in the repo as the source).
6. Blueprint sections: paste each blueprint.md section into its editor. Keep them as written; the prompt trims them.
7. Verify: Today for Nov 14 shows the Subway row; Week of Nov 8 spend shows $4.45; Current numbers show bench 94 x 8.

## Seed: exercises (from blueprint, Nov 2026)
Session order and rep ranges as in the program. `step` 5 lb for barbells, "next dumbbell" for DBs, one plate/pin for machines.

| session | pos | name | sets | reps | substitutions / notes |
|---|---|---|---|---|---|
| push | 1 | Bench press | 3 | 6-8 | |
| push | 2 | Seated dumbbell shoulder press | 3 | 8-10 | shoulder press machine |
| push | 3 | Incline dumbbell press | 3 | 8-12 | cable chest fly used Nov 11 |
| push | 4 | Cable or machine lateral raise | 3 | 12-15 | |
| push | 5 | Rope triceps pushdown | 3 | 10-15 | seated dip machine |
| pull | 1 | Lat pulldown | 3 | 8-12 | |
| pull | 2 | Chest-supported row | 3 | 8-12 | machine or T-bar |
| pull | 3 | Seated cable row | 2 | 10-12 | |
| pull | 4 | Face pull | 3 | 12-15 | |
| pull | 5 | EZ-bar curl | 3 | 8-12 | |
| pull | 6 | Hammer curl | 2 | 10-12 | |
| legs | 1 | Back squat | 3 | 6-8 | |
| legs | 2 | Romanian deadlift | 3 | 8-10 | did conventional deadlift Nov 6 |
| legs | 3 | Leg press | 3 | 10-12 | |
| legs | 4 | Lying leg curl | 3 | 10-12 | seated leg curl |
| legs | 5 | Standing calf raise | 3 | 12-15 | |
| upper | 1 | Overhead press (barbell) | 3 | 6-8 | bar is 45 lb |
| upper | 2 | Pull-up | 3 | 6-10 | assisted machine; weight = assist |
| upper | 3 | Dumbbell bench press | 3 | 8-12 | chest press machine |
| upper | 4 | One-arm dumbbell row | 3 | 8-12 | one dumbbell, not a total |
| upper | 5 | Dumbbell or machine lateral raise | 2 | 12-15 | |
| upper | 6 | Dumbbell curl | 2 | 10-12 | straight sets, no supersets |
| upper | 7 | Overhead triceps extension | 2 | 10-12 | |
| lower | 1 | Hack squat | 3 | 8-12 | Smith machine squat |
| lower | 2 | Hip thrust | 3 | 8-12 | |
| lower | 3 | Bulgarian split squat | 2 | 8-10 each leg | |
| lower | 4 | Leg extension | 3 | 12-15 | |
| lower | 5 | Seated leg curl | 3 | 10-12 | |
| lower | 6 | Calf raise | 3 | 12-15 | |

Optional after Wed/Sat: cable crunch or hanging knee raise 2-3 sets (store as `active = false` extras).

## Seed: exercise_targets (lb, as of Nov 15, 2026)
Bench 94 x 8 (next 8-8-8 at 94, then 99) · Shoulder press machine 50.7 x 12 (go up one step) · Cable chest fly 30 x 10 (or incline DB 60 x 8) · Lateral raise machine 35 x 13 / 40 x 10 (next 40 x 12) · Seated dip machine 91 x 15 (next 100) · Rope pushdown 27.5 x 15 · Lat pulldown 90 x 10 · T-bar row 60 x 12 (next 65) · Seated cable row 70 x 12 (next 75) · Face pull 47.5 x 10 · EZ-bar curl 30 x 15 (next 35) · Hammer curl 30 x 12 (next 35) · Back squat 84 x 6 (85-95) · Deadlift 84 x 8 (RDL ~85 next) · Leg extension 55 x 12 · Seated leg curl 60 x 10 · Standing calf raise 90 x 12 · OHP 55 x 6 (next 55 x 6-8, then 60) · Assisted pull-up 120 assist x 6 (next 110) · Chest press machine 70 x 10 (next 70 x 12) · One-arm DB row 60 x 10 · Lower: none yet.

## Seed: week_summaries (Week of Nov 8)
avg_kcal 2005 / 1900 · avg_protein 136 / 140 · spend 4.45 / 60 · avg_weight 74.4 (1 weigh-in) vs 75.1 · sessions 2 / 5 · change: on free-food days take meat or fish first, skip pastries, desserts, nuts and dried fruit; lean protein dinner; back to 5 sessions, Lower first.
