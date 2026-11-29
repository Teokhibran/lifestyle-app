# 08 Build plan

One phase per Claude Code session. Each phase ends with a deploy and a test on the iPhone. Don't start the next phase until the checks pass. Expect roughly 1-3 hours of Claude Code time per phase.

## Phase 0: skeleton on the phone
Build: Next.js app, Tailwind, Supabase auth (magic link, `ALLOWED_EMAIL` gate), middleware, bottom tabs with five empty screens, PWA manifest + icons + service worker, deploy to Vercel.
Checks:
- [ ] Open the Vercel URL in Safari, Add to Home Screen, it opens full screen with the tab bar.
- [ ] Login by email link works; another email is rejected.
- [ ] `npm run build`, `lint`, `typecheck` pass.

## Phase 1: data and import
Build: migrations for all tables in 03 with RLS and `updated_at` triggers; `lib/dates.ts`, `lib/totals.ts`, `lib/csv.ts` with tests; Settings screens (targets, budget, body, timezone, currency/rates, schedule); CSV import and export; Today screen reading real rows (no Claude yet); manual entry edit/delete.
Checks:
- [x] Import the Week of Nov 8 CSV; Today for Nov 14 shows the Subway row and totals; week spend shows 4.45 of 60. (Subway is on Nov 9 in the data.)
- [x] Export the same week; the file round-trips (import again → 0 inserted, N updated, 0 errors).
- [x] Vitest green.

## Phase 2: food log with Claude
Build: `lib/claude/*` (client, context loader, system prompt, tools `log_food`, `update_entry`, `delete_entry`, `log_weight`, `log_grocery`, `save_food`, `get_history`, `ask_user`), `/api/chat` in `log` mode with the tool loop and rate limit, `messages` table, Log screen (message list, composer, date chip), saved foods CRUD, quick-add, usage tracking.
Checks:
- [x] Type "2 eggs, 100 g egg whites, 2 whole wheat toast, 1 banana" → rows saved, reply is a table + totals line, portions marked approx where guessed.
- [x] "that was 3 eggs" → row updated, totals re-sent.
- [x] "74.4 this morning" → weight row; Today shows 74.4 kg / 164 lb.
- [x] Log the same new item twice → appears in Saved foods after the second time.
- [x] Usage page shows tokens for these calls.

## Phase 3: photos and spending
Build: `/api/upload`, client-side resize, image blocks in the Claude call, receipt → `log_grocery` + "Food spend this week" line, price notes offer, food photo estimates, Saturday-trip dating rule, spend bar on Today.
Checks:
- [x] Send a receipt photo → one grocery row with the right total; reply has the spend line.
- [x] Send a Saturday receipt with "for next week" → dated the coming Sunday, real date in notes.

## Phase 4: training
Build: `exercises`, `exercise_targets`, `workouts`, `workout_sets`; seed migration from 07; `lib/progression.ts` with tests; `log_workout` tool and matching; Train screen (week strip, session page, loose text logging, form logging, skipped); Current numbers page; program editor in Settings; training rules in the system prompt.
Checks:
- [x] "push: bench 94x8,8,8; shoulder press machine 55x10,10,9" → session saved; reply table shows next targets (bench → 99).
- [x] Hevy screenshot → sets parsed, same reply shape.
- [x] "skipped legs, sore hamstrings" → workout with status skipped; week strip shows it.
- [x] Current numbers show seeded values and update after a log.

## Phase 5: week planning
Build: blueprint sections editor + seed; `plans`, `week_summaries`; modes `stock_check`, `start_week`, `wrap`, `blueprint` with their prompts and tools; Plan screen (buttons, plan view, grocery checklist, recipe steps on demand, last wrap, past weeks, export); blueprint proposal diff + approve.
Checks:
- [x] Start week with a fridge photo → numbered stock table → marks → one-screen plan saved; grocery total vs budget shown; items tickable.
- [x] Wrap on the imported Week of Nov 8 → 6 lines with avg 2,005 kcal, 136 g protein, $4.45 of $60, 2 of 5 sessions; Current numbers updated; CSV export works.
- [x] Blueprint → at most 6 questions → proposal → approve → settings and program changed; reject → nothing changed.

## Phase 6: polish (pick as needed)
- Offline: queue the composer message when offline, send when back. **Done 2026-11-22.**
- Reminders: web push (iOS 16.4+ supports push for home-screen PWAs) for Saturday "start week", morning weigh-in, cook days. **Done 2026-11-22.**
- Hevy API import (Hevy Pro has an API key): pull sessions nightly. **Skipped (Teo, Nov 22: ending Hevy Pro; screenshots still work).**
- Receipt photo cleanup after 90 days. **Done 2026-11-22.**
- Barcelona: `EUR` base currency switch, metric lift units, new timezone; run Blueprint after the move.
- Weight chart (weekly averages) and lift charts. **Done 2026-11-22** (Progress screen).
- Haiku for plain food logs if monthly cost is more than wanted.

## Definition of done for the whole v1
He can delete the Claude project's weekly chats and run a full week (Sat start week → daily logs → Sat wrap) only from the phone app, with the same quality of estimates and replies as today.

---

# v2 build plan (from Nov 29)
v1 is done (Phases 0-6 above). v2 adds the game, the cookbook and the plan board on top, for both people. Read `00-whats-new-v2.md`, `10-gamification.md`, `11-recipes-and-planning.md`, the v2 sections at the end of 03/04/05, `06-ui.md` and `mockup/` first. One phase per session; each ends with a deploy and a test on the iPhone (both accounts where it matters).

## Phase 7: new look and navigation
Build (done Nov 29, with the dark look; see 7b): dark palette and fonts from 06; new bottom bar Home · Plan · (+) · Cookbook · Train with the quick sheet; a Home screen with the rings and "Next up" (real data, game parts as placeholders); restyle Log, Today, Train, Plan, Settings; Settings → Look (dark / follow iPhone); theme colour, manifest and icons updated. No schema change except the new `settings` columns.
Checks:
- [ ] (to test, now as look B in 7b) Home Screen app opens dark, status bar strip matches, nothing cut off at the bottom (DECISIONS iPhone notes).
- [x] Every v1 screen and old URL still works (Log modes, Today calendar, Progress, Settings pages, push links).
- [ ] (to test) Looks like the mockup on an iPhone.

## Phase 7b: switch to look B (bright and playful)
Phase 7 was built with the dark look (A). Teo then chose look B. Keep all of Phase 7's structure (navigation, Home, quick sheet, theme cookie, restyled screens) and change the look:
Build: `bright` theme (tokens, Nunito, chunky cards and buttons, bars, hero card, icon tiles, tab bar) from 06 "Look and feel"; migration: allow `theme in ('bright','dark','system')`, default `'bright'`, set existing `'dark'` rows to `'bright'` (both people only had the default); Settings → Look offers Bright / Dark / Follow iPhone; Home "Today" as three bars; streak + coins strip at the top; cartoon avatar; theme colours and app icon on purple; service worker cache bump.
Checks:
- [ ] (to test) Home Screen app opens bright and matches `mockup/Main.dc.html` on the iPhone; status bar strip matches; nothing cut off at the bottom.
- [ ] (to test) Settings → Look switches between Bright, Dark and Follow iPhone; Dark still looks as Phase 7 built it.
- [x] Text on white passes contrast (ink colours for text, fills only for bars and tiles).
- [x] Every screen and old URL still works (checked locally at iPhone size).

## Phase 8: game core
Build: game tables and `household_players()`; `lib/game/*` with tests; awards wired into entries, weight, receipts, workouts (idempotent; outbox resends safe); Home hero card, XP bar, streaks, quests, chest, XP pop, level-up; Day report; `/api/cron/game` + hourly job in `scripts/setup-reminder-cron.sh`; Profile (avatar, stats hex, achievements, heatmap, link to Progress); Settings → Game; reply line with game progress; 20:30 reminder mentions the protein quest.
Checks:
- [x] Logging a meal shows +10 XP; resending the same message (outbox) doesn't double-award. (Checked locally: second award for the same row pays 0; the chat route already returns the first reply for a resend.) (to test) on the iPhone Log.
- [ ] (to test) Protein target completes the quest; 3 quests open the chest. (Unit-tested.)
- [ ] (to test) Next morning shows yesterday's Day report (both accounts, each their own). (Day close checked locally via /api/cron/game.)
- [x] A rest day doesn't break the training streak; a day under the floor gets no calorie XP. (Unit tests.)
- [ ] (to test) Partner chip shows level only; no food or weight is reachable through game APIs (check with the other account). (`household_players()` returns name, level, title, avatar, streak counts only; game tables are read-own-rows only.)

## Phase 9: training, game-ified
Build: Train session → Start → set logger (prefilled targets, per-side weights, rest timer) saving through `/api/workouts`; PR detection + gold flash; lift levels; STR stat; workout XP.
Checks:
- [ ] (to test) A full Push session logged in the set logger shows next targets like the Log does (bench → 99). (Same `logWorkout` path as the Log and form; checked the logger renders with targets prefilled locally, nothing saved.)
- [ ] (to test) A PR gives XP and shows on Current numbers / Progress. (Unit-tested PR rule; PRs show in gold on the Lifts page, the Current numbers page renamed.)

## Phase 10: cookbook
Build: recipe tables, bucket `recipes`, import pipeline (JSON-LD, readable text, YouTube transcript, TikTok/Instagram oEmbed, photos, video frames), units and rules tables, nutrition from saved foods + one Haiku call, preview + save, Cookbook grid, recipe page (per-person swaps, servings scaling), Ideas (Haiku), Cooking mode, cooked → leftovers, `scripts/seed-recipes.py` for Teo's rotation, `/api/import-share` + Shortcut help, `numbers_pending` at the cap.
Checks:
- [ ] (to test) A recipe site with JSON-LD imports with no Claude call for the structure (Usage shows only the small nutrition call or none). (JSON-LD parsing unit-tested on 3 fixtures; a live import of a page without JSON-LD worked with one Haiku call.)
- [ ] (to test) A YouTube link imports from the transcript; guessed amounts marked approx.
- [ ] (to test) A TikTok link with a full caption imports; one without asks for a screen recording, and that works.
- [x] A recipe with rice shows Teo's swap but not his wife's (unless her rules say so). (Unit test; swaps come from each person's own blueprint rules.) (to test) on both phones.
- [ ] (to test) Share → Shortcut → import screen opens with the link. (Setup steps in Settings → Shortcut.)
- [ ] (to test) Month's Claude spend still under $3 after 10 imports. (Each import is at most 2 Haiku calls, counted in Usage under the cap.)

## Phase 11: plan board
Build: `meal_plan_slots`, `cook_batches`, `leftovers`, `pantry_items`, `grocery_lists`; board UI (day strip, slots, picker sorted by fit, batches across both boards, free food and eat-out cards, locks); `lib/plan/fill.ts` (code) + Reshuffle; Suggest (code) + New idea (Haiku); household grocery list with ticks → pantry and Cheaper swaps; Ate it / Ate it, but…; Start week saves into the board; Next up and Leftovers on Home; cook-day reminder lists the batch recipes from the board.
Checks:
- [x] Fill my week on an empty board: every day in kcal range and protein within 15 g, leftovers used first, no Claude call. (Unit tests, and locally on Teo's real cookbook: 1,846-1,954 kcal and 154-158 g every day; test slots removed.)
- [x] Locked slots survive Reshuffle. (Checked locally.)
- [ ] (to test) Both boards feed one grocery list; total vs $100 updates as cards move. (Unit-tested aggregation across two boards; needs the second account.)
- [ ] (to test) Ate it logs the row for the person who tapped, fills the ring, takes a leftover portion.

## Phase 12: boss, shop, habits, wrap
Build: household boss (damage from both people, names, settle at wrap or Sunday's job, loot); Wrap boss-fight screen before the 6-line summary; shop (household items, personal coins, shared history); habits as quests and streaks; achievements full starter set incl. Team Kill.
Checks:
- [x] A sample week with both people's data drains the boss by the right amounts (unit test: two members, one week over budget). (to test) Second person's Wrap shows the settled result.
- [ ] (to test) Buying a reward subtracts the buyer's coins only. (Server spends only the buyer's `game_state.coins`, with a conditional update; refusing when short was checked locally.)
- [x] A custom habit appears as a quest and keeps a streak. (Checked locally: shows as a quest, pays once a day when the target is met; streak kept at the day close.) (to test) on the iPhone.

## Later (v2 polish)
Sound pack, avatar gear art, Barcelona switch (EUR, kg, Europe/Madrid, cron hour), weekly couple challenge picker for the boss.

## Definition of done (v2)
A full week runs from the phone for both: Saturday wrap (boss result) and plan (board + household grocery list), shopping from the list, Sunday cooking mode, daily Ate it and Log messages, gym in the set logger, and Claude spend still under $3 a month.
