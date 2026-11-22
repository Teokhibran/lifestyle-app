# 03 Data model (Postgres on Supabase)

All tables: `id uuid primary key default gen_random_uuid()`, `user_id uuid not null default auth.uid()`, `created_at timestamptz default now()`, `updated_at timestamptz default now()` (trigger). RLS: `user_id = auth.uid() and is_allowed()` for select/insert/update/delete (`is_allowed()` checks the signed-in email against `app_allowed_emails`).

## households, household_members (shared groceries and budget)
Two people, one home. `households`: `name`, `weekly_budget` (numeric, base currency), `pantry_start` (numeric, value of food at home when tracking began; null = 0). `household_members`: `household_id`, `user_id` (unique). `ensure_household()` puts the caller in the one household. Grocery rows carry `entries.household_id` and are visible to both members. `household_spend(from, to)` returns `(kind, currency, total)`: household groceries + each member's `source = out` food. `household_pantry(from, to, asof)` returns `(kind, scope, currency, total, unknown)`: `bought` = household groceries, `used` = every member's `source = home` food cost, for the week (`scope = week`) and up to `asof` (`to_date`). Stock left = pantry_start + bought − used.

## settings (one row per user)
| column | type | notes |
|---|---|---|
| timezone | text | `America/Chicago` |
| currency | text | base currency, `USD` |
| rates | jsonb | `{ "EUR": 1.08, "IDR": 0.000061 }` value of 1 unit in base currency |
| kcal, protein_g, carbs_g, fat_g, fiber_g | numeric | daily targets (1900, 140, 210, 55, 30) |
| sodium_mg_max, sat_fat_g_max | numeric | 2300, 23 |
| ~~weekly_budget~~ | | moved to `households.weekly_budget` (shared) |
| goal_weight_kg, start_weight_kg | numeric | 72, 78 |
| height_cm, birth_year | int | 173, 1995 |
| water_bottle_ml, bottles_rest, bottles_gym | int | 890, 3, 4 |
| schedule | jsonb | `{ "sun":"rest","mon":"push","tue":"pull","wed":"legs","thu":"rest","fri":"upper","sat":"lower" }` |
| sessions_per_week | int | 5 |
| cook_days | text[] | `{sun,wed}` |

## entries (food, grocery, weight rows) — mirrors the old tracker row schema
| column | type | notes |
|---|---|---|
| date | date | local calendar date |
| household_id | uuid null | set on grocery rows (shared with the household) |
| seq | int | order within the day |
| legacy_id | text | old id like `2026-10-05-L2`, kept on import; generated on export |
| meal | text | breakfast, lunch, dinner, snack, grocery, weight |
| item | text | |
| qty | numeric | grams for food, kg for weight, null for grocery |
| unit | text | g, ml, piece, kg, ... |
| source | text | home, out, grocery, null (weight) |
| cost, currency | numeric, text | |
| kcal, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sat_fat_g | numeric | null = unknown, never 0 for unknown |
| sodium_mg, potassium_mg, calcium_mg, iron_mg, magnesium_mg, zinc_mg | numeric | |
| vit_a_mcg, vit_c_mg, vit_d_mcg, b12_mcg, folate_mcg | numeric | |
| notes | text | |
| approx | boolean | true when the portion was guessed (the old "~") |
| food_id | uuid null | fk foods |
| message_id | uuid null | the message that created it |

Indexes: `(user_id, date)`, `(user_id, date, seq)`.

### CSV header (exact order; import and export)
```
id,date,meal,item,qty,unit,source,cost,currency,kcal,protein_g,carbs_g,fat_g,fiber_g,sugar_g,sat_fat_g,sodium_mg,potassium_mg,calcium_mg,iron_mg,magnesium_mg,zinc_mg,vit_a_mcg,vit_c_mg,vit_d_mcg,b12_mcg,folate_mcg,notes
```
`id` → `legacy_id`; `approx` is shown as a leading `~` in `item` on export and parsed off on import.

## foods (saved foods)
| column | type |
|---|---|
| slug | text unique per user (`overnight-oats`) |
| name, serving | text (`1 scoop (31 g)`) |
| aliases | text[] |
| same nutrient columns as entries, per serving | numeric |
| cost, currency | numeric, text |
| source_default | text (home/out) |
| times_used | int |

## workouts (one session)
| column | type | notes |
|---|---|---|
| date | date | |
| session_type | text | push, pull, legs, upper, lower, cardio, other |
| planned_type | text null | what the schedule said that day, if different |
| status | text | done, skipped, moved |
| duration_min | int null | |
| raw_text | text | what he typed / OCR of screenshot |
| notes | text | "skipped legs, sore hamstrings" |

## workout_sets
| column | type |
|---|---|
| workout_id | uuid fk |
| exercise_id | uuid fk null (matched to program) |
| exercise_name | text (as logged) |
| set_no | int |
| weight | numeric |
| unit | text (lb/kg) |
| reps | int |
| is_warmup | boolean |

## exercises (the program)
| column | type | notes |
|---|---|---|
| session_type | text | push, pull, legs, upper, lower |
| position | int | order in the session |
| name | text | "Bench press" |
| aliases | text[] | names Hevy uses |
| sets | int | 3 |
| rep_min, rep_max | int | 6, 8 |
| substitutions | text[] | "chest press machine" |
| notes | text | "DB weights are Hevy totals for both hands" |
| step | numeric, step_unit | smallest increase (2.5 kg / 5 lb / "next dumbbell") |
| active | boolean | |

## exercise_targets (Current numbers)
| column | type | notes |
|---|---|---|
| exercise_id | uuid fk | |
| as_of | date | |
| best_weight, unit, best_reps | numeric, text, int | best working set that week |
| next_weight, next_reps_text | numeric, text | "8-8-8 at 94, then 99" |
| source | text | wrap / manual / log |

## blueprint_sections (free text Claude reads)
| column | type | notes |
|---|---|---|
| key | text | `rules`, `cooking`, `stores_prices`, `schedule_notes`, `goal_notes`, `last_week` |
| title | text | |
| body_md | text | markdown |
| position | int | |

Seed from the current blueprint.md sections (07-migration).

## plans (weekly plan from Start week)
| column | type |
|---|---|
| week_start | date unique per user |
| stock_check | jsonb (`[{item, bought, state: gone/some/untouched, left_text}]`) |
| training | jsonb (by day: session, exercises with target) |
| cooking | jsonb (`[{name, portions, kcal_per, protein_per, cook_day, uses_leftovers, steps_md?}]`) |
| groceries | jsonb (`[{item, amount, est_price, store, checked}]`) |
| grocery_total, budget | numeric |
| notes_md | text |

## week_summaries (from Wrap)
| column | type |
|---|---|
| week_start | date unique per user |
| avg_kcal, avg_protein, target_kcal, target_protein | numeric |
| spend, budget | numeric |
| avg_weight_kg, prev_avg_weight_kg, weigh_ins | numeric, numeric, int |
| sessions_done, sessions_planned | int |
| low_nutrients | jsonb |
| leftovers_md, change_next_week_md, summary_md | text |

## messages (the Log chat)
| column | type |
|---|---|
| week_start | date |
| date | date (the day the message is about) |
| role | text (user / assistant) |
| content | text |
| image_path | text null (Storage path) |
| entry_ids | uuid[] |
| workout_id | uuid null |
| tokens_in, tokens_out | int (for cost tracking) |

## Views / helpers (SQL or lib)
- `day_totals(date)`: sums of nutrients and cost for food rows that day.
- `week_spend(week_start)`: sum of cost for the household's grocery rows + every member's `source = out` food rows in the week, converted to base currency.
- `week_weight_avg(week_start)`: average of weight rows.
- Both implemented in `lib/totals.ts` with unit tests; SQL views optional.
