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
