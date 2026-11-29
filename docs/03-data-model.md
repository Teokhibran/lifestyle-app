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

---

# v2 additions (game, cookbook, plan board)

Same conventions: `id`, `created_at`, `updated_at` trigger, RLS with `is_allowed()`, and a `grant ... to authenticated` for every new table (see DECISIONS). Two kinds of ownership:
- **Personal** (`user_id = auth.uid()`): game state, XP, quests, streaks, achievements, habits, plan slots, recipe ratings.
- **Household** (`household_id = my_household_id()`, set by a trigger like `entries_set_household()`): recipes, imports, cook batches, leftovers, pantry items, grocery lists, bosses, shop items, purchases. Both members can read and write.
Partner info for the game goes through a `security definer` function `household_players()` that returns only `(user_id, display_name, level, title, avatar, streaks, boss_damage)`, never food or weight.

## settings (new columns)
`display_name text`, `max_loss_kg_week numeric default 0.7`, `theme text default 'dark'` (dark / system), `show_game_to_partner boolean default true`, `game_sounds boolean default false`.

## recipes (household)
| column | type | notes |
|---|---|---|
| household_id | uuid | |
| added_by | uuid | user |
| title | text | |
| photo_path / photo_url | text null | Storage bucket `recipes` (private) or external thumbnail URL |
| source_type | text | link, youtube, tiktok, instagram, video, photo, claude, manual, log, seed |
| source_url | text null | always kept |
| servings | numeric | |
| prep_min, cook_min | int null | |
| tags | text[] | |
| ingredients | jsonb | `[{name, grams, qty_text, est_price, currency, approx, food_id?}]` |
| steps | jsonb | `[{n, text, timer_sec}]` |
| per_serving | jsonb | row-schema nutrient keys + `cost`, `currency` |
| numbers_pending | boolean | true when nutrition waits for Claude (cap reached) |
| times_cooked | int default 0 | |
| archived | boolean | |

## recipe_ratings (personal)
`recipe_id, user_id, rating 1-5, is_favourite, notes, my_version jsonb null` (the person's saved swaps, e.g. rice → sweet potato).

## recipe_imports (household; job log)
`input_type, input jsonb (url or storage paths), status (queued/fetching/extracting/adapting/done/failed/needs_media), step_text, recipe_draft jsonb, recipe_id, error, cost_usd`. The import screen polls it.

## meal_plan_slots (personal)
| column | type | notes |
|---|---|---|
| user_id | uuid | |
| week_start, date | date | |
| slot | text | breakfast, lunch, dinner, snack |
| position | int default 0 | two items in one slot |
| kind | text | recipe, free_food, eat_out, leftover, custom |
| recipe_id | uuid null | |
| servings | numeric default 1 | |
| batch_id | uuid null | cook_batches |
| label | text null | "Campus lunch", "Halal Guys 1/3" |
| est | jsonb | kcal, protein_g, cost for non-recipe slots |
| locked | boolean | kept on Reshuffle |
| eaten_entry_id | uuid null | set by "Ate it" |

## cook_batches (household)
`week_start, recipe_id, cook_date, portions_planned, portions_made, cooked_by, cooked_at`.

## leftovers (household)
`recipe_id, label, portions_left, cooked_on date, batch_id`.

## pantry_items (household)
`name, state (full/some/low/gone), source (receipt/stock_check/grocery_tick/manual)`. Separate from the money-based `household_pantry()`; both stay.

## grocery_lists (household)
`week_start (unique per household), items jsonb [{name, amount_text, grams, est_price, store, checked, checked_by, from_users[], recipe_ids[]}], total, budget, locked_at`. New weeks use this; `plans.groceries` stays for old weeks.

## Game tables
| table | owner | columns |
|---|---|---|
| game_state | personal (1 row) | level, xp_total, xp_into_level, coins, title, avatar jsonb, stats jsonb `{str,end,nut,dis,chef,gold}`, stats_updated_at, last_closed_date |
| game_config | personal (1 row) | xp_table jsonb, level_curve jsonb, titles jsonb |
| xp_events | personal | at, date, kind, xp, coins, ref_table, ref_id, note. **Unique (user_id, kind, ref_id, date)**. |
| streaks | personal | kind (log, protein, training, habit:<id>), current, best, shields, last_date |
| quests | personal | date, key, title, target jsonb, progress, done_at, xp, coins |
| achievements | global, read-only | key, title, description, hint, icon, xp, coins, rule jsonb |
| user_achievements | personal | achievement_key, unlocked_at |
| day_reports | personal | date, xp, quests_done, rings jsonb, line, seen_at |
| habits / habit_logs | personal | name, icon, schedule jsonb, xp, stat_key, check_type, target_number / habit_id, date, value |
| bosses | household | week_start (unique per household), name, damage jsonb `{training, protein, kcal, budget, data}`, by_user jsonb (counts per member), result (win/lose/null), settled_at, loot jsonb |
| shop_items | household | title, icon, price_coins, added_by, active |
| purchases | household | shop_item_id, user_id, at, coins |
