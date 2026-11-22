# Decisions

One line each, newest last.

- 2026-11-21: Login is email + password (replaces magic link). Supabase only lets you edit the login email after setting up your own email sender, and its built-in email reaches only the account owner at ~2 emails an hour. Passwords also work inside the iPhone home-screen app. Sign-ups are off; the two accounts are made in the Supabase dashboard.
- 2026-11-17: Next.js 16 (current) instead of 15; the auth gate lives in `proxy.ts` (the new name for `middleware.ts`).
- 2026-11-17: Two users (Teo and his wife). `ALLOWED_EMAILS` is a comma-separated list; sign-in is refused for any other email, checked in the server and in the database.
- 2026-11-17: `/api/chat` body follows 05: `{ text?, imagePath?, date, mode? }`; the server works out the week from `date`.
- 2026-11-17: Hand-written service worker (`public/sw.js`) caching the app shell only; `@serwist/next` doesn't fit Next 16's default bundler.
- 2026-11-17 (Phase 4): exercises get `step_text` (e.g. "next dumbbell") next to numeric `step`, and `rep_note` (e.g. "each leg").
- 2026-11-17 (Phase 4): per-hand / per-leg exercises: `exercises.per_side = true`; sets store the weight per side and the app shows both per-side and total weight; next target is given per side.
- 2026-11-17 (Phase 4): Current numbers logged under a substitution name (shoulder press machine, T-bar row, cable fly) are matched to the program exercise that lists it as a substitution.
- 2026-11-21: Production URL is https://lifestyle-app-gules.vercel.app (Vercel project `lifestyle-app`, team `teo-e58a`); pushes to `main` deploy.
- 2026-11-21 (Phase 1, from Teo): groceries and the weekly food budget are **shared** with his wife (same home). Food rows, weight, training, targets stay per person. Needs a household (two members): grocery rows and `weekly_budget` belong to the household and both can see them; "food spend this week" = household grocery receipts + each person's own food bought out. Settle in Phase 1 how home-cooked food cost is split per person (simplest: each person's row cost = their portion's cost from known prices).
- 2026-11-22 (Phase 1): household = `households` + `household_members`. One home per deployment: the first user to open the app creates it, the second joins it (`ensure_household()`). `weekly_budget` lives on `households` (not `settings`), in each viewer's base currency.
- 2026-11-22 (Phase 1): grocery rows get `entries.household_id` (trigger) and both members can see/edit them. Food spend this week = household grocery rows + every member's `source = out` rows, via `household_spend()` which returns totals only, so neither sees the other's food rows.
- 2026-11-22 (Phase 1): home-cooked cost split: each person's food row `cost` is their portion's cost from known prices; it is not added to spend (the grocery receipt already counts it).
- 2026-11-22 (Phase 1): DB allow list `app_allowed_emails`, copied from `ALLOWED_EMAILS` by `scripts/sync-allowed-emails.sh`; every RLS policy also requires `is_allowed()`.
- 2026-11-22 (Phase 1): new Supabase projects don't grant new tables to API roles; migration `..._table_grants.sql` grants them to `authenticated` (RLS still filters rows). New tables need a grant too.
- 2026-11-22 (Phase 1): the old tracker also marks guesses with a lone `~` in `notes` ("~", "free ~"); import sets `approx` and keeps the notes as written. `~500-700 kcal` does not count.
- 2026-11-22 (Phase 1): CSV rows without an `id` are rejected (reported as errors). Export gives id-less rows an id like `2026-11-14-L3` and saves it, so re-importing matches.
- 2026-11-22 (Phase 1): export contains only your own rows (not the partner's shared grocery rows), so importing it never duplicates their receipts.
- 2026-11-22 (Phase 1): weight rows in `lb` in a CSV are stored as kg with "164 lb" added to notes.
- 2026-11-22 (Phase 1): saved foods import from the old tracker's CSV (`id,name,serving,aliases,...`, aliases split on `;`) in Settings → Data, instead of JSON.
- 2026-11-22 (Phase 1): manual "Add row" on Today (full row form). Quick-add from saved foods stays in Phase 2.
- 2026-11-22 (Phase 1): the build plan says Nov 14 shows the Subway row, but in the data Subway is Mon Nov 9 (`2026-11-09-L1`); checked there.
- 2026-11-22 (Phase 1): migrations are applied with `npm run db:push` using `SUPABASE_DB_URL` (session pooler, `aws-0-us-west-2`) in `.env.local`; the direct host is IPv6-only.
- 2026-11-22 (after Phase 1, from Teo): track food stock at home. Stock left = `households.pantry_start` (value at home when tracking began, null = 0) + household grocery receipts − every member's home-food row cost, up to the day shown. Via `household_pantry()`, totals only. Shown on Today with this week's bought/used. Home rows with no cost are counted and flagged, not guessed.
- 2026-11-22: Today's date picker is a month calendar sheet (dots on days with rows) instead of the native date input, which was hard to find on iPhone.
- 2026-11-22: Vercel functions pinned to `pdx1` (next to Supabase us-west-2); settings and session lookups cached per request. Production /today per day: ~1.0 s before, ~0.35 s after (first load after a deploy or idle is still 2-3 s, a cold start).
- 2026-11-22 (from Teo): shared weekly food budget is $100 for the two of them (was $60 for him alone). Set on the household; the seeded blueprint line says so.
- 2026-11-22 (Phase 2): Claude call = `claude-sonnet-5-5` (ANTHROPIC_MODEL), effort `low` for quick replies, `max_tokens` 8000 (spec's 1500 leaves no room for thinking), server-side `fallbacks: "default"` (beta) so a refused request retries on another model. Rules + notes + saved foods are a cached system block; today's rows and the week go in a second, uncached block.
- 2026-11-22 (Phase 2): the system prompt says "the user", not "Teo", because his wife uses the same prompt. Each person's blueprint sections are their own; Teo's were loaded from `docs/seed/` with `scripts/seed-blueprint.py` (Program and Current numbers wait for the training phase).
- 2026-11-22 (Phase 2): "log an item twice → saved": the server checks if a row with the same item name was logged before and returns `save_food_suggested`; the prompt tells Claude to call `save_food` then. Deterministic, no extra context needed.
- 2026-11-22 (Phase 2): tool calls run one at a time (rows keep their order), results go back in one message. Up to 8 steps per message. History = the week's last 20 messages as plain text.
- 2026-11-22 (Phase 2): the Log shows one day's conversation (date chip). "Edit rows" under a reply opens Today for that day rather than a per-row sheet.
- 2026-11-22 (Phase 2): quick-add rows: `qty` = servings, `unit` = "serving", notes "1.5 x 1 scoop (31 g)", numbers scaled from the saved food.
- 2026-11-22 (Phase 2): no model selector yet (env var only). Usage page estimates cost from list prices per model, including cache reads/writes (new `messages` columns).
- 2026-11-22 (from Teo): keep Claude cheap, about $3. Model is now `claude-haiku-5-5` (ANTHROPIC_MODEL, also the code default; Haiku has no server-side fallback, so none is sent). `CLAUDE_SPEND_CAP_USD` (default 3) caps the estimated spend per calendar month for the whole household via `household_claude_usage()`; at the cap the Log stops and Quick add still works. A key can be swapped any time by re-running `./scripts/set-anthropic-key.sh`.
- 2026-11-22 (Phase 2 checks): the server saves a food itself the second time an item is logged (serving = the portion logged, numbers from that row) and links the row; Haiku often ignored a save hint. The prompt says each message is new food unless it clearly corrects, and history no longer repeats the message being answered.
