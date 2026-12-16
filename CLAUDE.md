# CLAUDE.md — lifestyle-app

Personal food, training, groceries and budget tracker for two users (Teo and his wife), each with their own data. Phone-first web app installed as a PWA on iPhone. Spec lives in `docs/`; read `docs/08-build-plan.md` to see which phase we are on. v1 (Phases 0-6) is done; v2 (Phases 7-12: game, cookbook, plan board) starts from `docs/00-whats-new-v2.md`.

## Stack
- Next.js (App Router) + TypeScript + Tailwind. Server code in route handlers under `app/api/`.
- Supabase: Postgres, Auth (email + password; sign-ups off), Storage (bucket `receipts`). SQL migrations in `supabase/migrations/`. Row Level Security on every table.
- Anthropic SDK (`@anthropic-ai/sdk`) called only from the server. Model from `ANTHROPIC_MODEL` env var, default `claude-haiku-5-5` (cheap; `CLAUDE_SPEND_CAP_USD` caps monthly spend, default 3).
- Vercel for hosting. `main` deploys to production.

## Rules
- Never put `ANTHROPIC_API_KEY` or the Supabase service key in client code. Client uses the anon key only.
- Only the emails in `ALLOWED_EMAILS` (comma-separated) may sign in. Enforce in `proxy.ts` (Next 16 name for middleware), the server, and the database.
- Dates are local calendar dates (`YYYY-MM-DD`), timezone from `settings.timezone`. Weeks run Sunday to Saturday. Never use UTC midnight for "today".
- Numbers in nutrient and cost columns are numbers or `null`. Never write 0 for unknown.
- Follow the row schema in `docs/03-data-model.md` exactly; the CSV import/export header order is fixed and matches the old tracker.
- Keep the Claude prompts in `lib/claude/prompts/*.ts` and tool JSON schemas in `lib/claude/tools.ts`. Do not scatter prompt text through components.
- Every Claude reply shown to the user is short: table + totals + at most one line of advice (see `docs/04-claude-integration.md`).
- UI fits an iPhone screen: one column, bottom tab bar, large tap targets, no horizontal scroll except inside tables.
- Prefer boring, well-known libraries. No state management library; React state + server actions/route handlers is enough.
- Write a migration for every schema change. Never edit an applied migration.

## v2 rules (game, cookbook, plan board)
- Look: match `docs/mockup/` and the tokens in `docs/06-ui.md`. Look B "Bright and playful" is the default theme (dark and follow-iPhone are options). Animations with framer-motion; respect reduced motion. Keep the iPhone shell decisions in DECISIONS (status bar `default`, version reload, outbox).
- XP, coins, streaks, quests and boss damage are written only by `lib/game/*` on the server, next to the data write that earned them, with an idempotency key. Never trust the client or Claude for awards.
- Game rules in `docs/10-gamification.md` are part of the spec: calorie floor `max(1200, target − 400)`, no bonus beyond `max_loss_kg_week`, rest days never break streaks.
- Privacy between the two people: the game, boss and partner chip never expose the other person's food rows, nutrients or weight. Partner data only via `household_players()`.
- Household-owned: recipes, imports, cook batches, leftovers, pantry items, grocery lists, bosses, shop. Personal: game state, quests, streaks, achievements, habits, plan slots, ratings.
- Claude stays on Haiku under the $3 cap. Fill my week, Ate it, grocery lists, swaps and the game are plain code. Recipe imports keep `source_url` and list every change.

## Commands
- `npm run dev` local, `npm run build` must pass before committing, `npm run lint`, `npm run typecheck`.
- `npm run db:push` applies `supabase/migrations/*` (uses `SUPABASE_DB_URL` from `.env.local`). New tables need a `grant ... to authenticated` too. `./scripts/sync-allowed-emails.sh` after changing `ALLOWED_EMAILS`. `./scripts/set-anthropic-key.sh` sets the Claude key locally and in Vercel. `scripts/seed-blueprint.py` and `scripts/seed-training.py` load one user's notes and program from `docs/`.
- `npm run test` runs Vitest unit tests for `lib/` (parsers, totals, week math, CSV).

## Working style
- Do one phase from `docs/08-build-plan.md` at a time. Finish with its acceptance checks and a short summary of what changed.
- When the spec is unclear, pick the simplest option, do it, and note the choice in `docs/DECISIONS.md` (one line each). Ask only when a wrong guess would be expensive (schema, auth, money).
- Keep commits small with plain messages.

## Jira

All tasks and status live in Jira, project SCRUM (teokhibran.atlassian.net). Before you start, find the task for this
work (or ask Teo for its key) and move it to In Progress with a comment saying what you're about to do. Put the key in
the branch name and the pull request title, e.g. `SCRUM-12-lesson-ladder` and "SCRUM-12: lesson ladder". When you
finish, comment what was done, the PR link and anything Teo must do, then move the task to Testing (or Done if nothing
is left for Teo). Anything that needs Teo gets a new task with the `waiting-on-teo` label. Never start another tracker
or to-do list. Never delete a Jira item. No app code for a feature until its Confluence spec is marked Approved.
This repo: labels `lifestyle-app` and `personal`, epic SCRUM-88 (Lifestyle app). This app gets no wireframes or Confluence specs (Teo, 16 Dec 2026), so instead of an Approved spec, new feature work needs Teo's yes as a comment on its Jira task. Bug fixes only need the task. If the session has no Atlassian connector, write the same start and finish notes in the pull request and say so; a thread on Teo's personal account copies them to Jira.
