# CLAUDE.md — lifestyle-app

Personal food, training, groceries and budget tracker for two users (Teo and his wife), each with their own data. Phone-first web app installed as a PWA on iPhone. Spec lives in `docs/`; read `docs/08-build-plan.md` to see which phase we are on.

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

## Commands
- `npm run dev` local, `npm run build` must pass before committing, `npm run lint`, `npm run typecheck`.
- `npm run db:push` applies `supabase/migrations/*` (uses `SUPABASE_DB_URL` from `.env.local`). New tables need a `grant ... to authenticated` too. `./scripts/sync-allowed-emails.sh` after changing `ALLOWED_EMAILS`. `./scripts/set-anthropic-key.sh` sets the Claude key locally and in Vercel. `scripts/seed-blueprint.py` and `scripts/seed-training.py` load one user's notes and program from `docs/`.
- `npm run test` runs Vitest unit tests for `lib/` (parsers, totals, week math, CSV).

## Working style
- Do one phase from `docs/08-build-plan.md` at a time. Finish with its acceptance checks and a short summary of what changed.
- When the spec is unclear, pick the simplest option, do it, and note the choice in `docs/DECISIONS.md` (one line each). Ask only when a wrong guess would be expensive (schema, auth, money).
- Keep commits small with plain messages.
