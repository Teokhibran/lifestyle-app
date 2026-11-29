# 02 Architecture

## Overview
```
iPhone (Safari PWA)  ──HTTPS──>  Next.js on Vercel
                                   ├─ pages (React, Tailwind)
                                   ├─ app/api/*  route handlers (server only)
                                   │     ├─ Supabase (service role) for data
                                   │     └─ Anthropic API for parsing/planning
                                   └─ Supabase Auth (magic link) via @supabase/ssr
Supabase: Postgres + Auth + Storage (receipt photos)
```

## Stack
- **Next.js 15, App Router, TypeScript, Tailwind CSS.** Server components for reads, route handlers for writes and Claude calls.
- **Supabase.** Postgres with RLS; Auth with email magic link; Storage bucket `receipts` (private, signed URLs). Use `@supabase/ssr` for cookie-based sessions.
- **Anthropic SDK** (`@anthropic-ai/sdk`). Server only. Tool use for structured output (see 04). Vision for photos (receipts, fridge, Hevy screenshots). Model in `ANTHROPIC_MODEL`; default `claude-sonnet-5-5`. Allow `claude-haiku-5-5` as a cheaper option for plain food parsing if cost matters.
- **Vercel.** Git-connected deploys. Environment variables set in the Vercel dashboard.
- **PWA.** `app/manifest.ts` (name, icons, `display: standalone`, `start_url: /log`), `apple-touch-icon`, `viewport-fit=cover`, theme color. Service worker with `@serwist/next` (or `next-pwa`) caching the app shell only. Data is always fetched live; offline queueing is a later phase.

## Auth and access
- Magic link to the one address in `ALLOWED_EMAIL`. `middleware.ts` redirects unauthenticated users to `/login` and signs out any other email.
- RLS: every table has a `user_id` column defaulting to `auth.uid()`; policies allow only `auth.uid() = user_id`. Server routes use the user's session (not the service key) wherever possible so RLS stays in force. Service key only for the CSV import job and migrations.

## Claude call path
1. Client posts `{ text?, image?, date, week_start }` to `/api/chat`.
2. Server loads context: settings, blueprint sections, saved foods (names + aliases + nutrients), today's entries, this week's spend, this week's workouts and current numbers, the last ~20 messages for this week.
3. Builds system prompt (04) and calls Claude with tools. Loops on tool calls: each tool writes to the database and returns a result; stop when Claude ends its turn.
4. Saves the user message and the assistant reply to `messages`. Returns reply + changed entries.
5. Client re-renders Log and Today.

Keep requests under Vercel's function timeout (set `maxDuration = 60` on the route). Stream the final text if easy; not required.

## Dates and weeks
- `settings.timezone` (start: `America/Chicago`; later `Europe/Madrid`). "Today" = calendar date in that zone.
- Week = Sunday to Saturday. `week_start(date)` helper in `lib/dates.ts`, unit-tested.
- Logging after Saturday's wrap still belongs to Saturday's date. Saturday grocery trips for the coming week are dated the coming Sunday with the real date in `notes`.

## Units and money
- Weight stored in kg (`qty`), with the typed unit in `notes`. Display both kg and lb in Today and Wrap.
- Lifts stored as typed (`weight`, `unit` lb/kg). Hevy dumbbell numbers are totals for both hands except one-arm rows; note this in the program's exercise `notes`.
- Costs stored with `currency`. Totals shown in `settings.currency` using `settings.rates` (value of 1 unit of the other currency in the base currency).

## Costs (expected)
- Vercel Hobby: free. Supabase Free: free (project pauses after a week of no traffic; opening the app wakes it, or use a free cron ping).
- Anthropic API: pay per token. His load is maybe 10-20 calls a day with a few thousand tokens of context each. Likely a few dollars a month; check the console after week one and switch food parsing to Haiku if needed.

## Security notes
- API key and service key only in server env. `.env.local` is gitignored.
- Rate-limit `/api/chat` to e.g. 60 calls/hour per user (simple in-memory or Supabase counter) so a stuck client can't run up the bill.
- Receipt photos: private bucket, signed URLs valid 1 hour, deleted after 90 days (cron, later phase).

## Repo layout
```
app/
  (auth)/login/page.tsx
  (app)/log/page.tsx  today/  train/  plan/  settings/
  api/chat/route.ts  api/entries/  api/workouts/  api/plan/  api/wrap/  api/blueprint/  api/import/  api/export/
  manifest.ts  layout.tsx
components/        BottomTabs, Composer, MessageList, EntryTable, TotalsBar, SessionCard, GroceryList...
lib/
  supabase/        client.ts server.ts
  claude/          client.ts prompts/ tools.ts run.ts
  dates.ts totals.ts progression.ts csv.ts
supabase/migrations/
docs/
```

## v2 additions
- New packages: `framer-motion`, `canvas-confetti`, `lucide-react`, `@mozilla/readability`, `jsdom`, `youtube-transcript`. Charts stay on the existing `LineChart`/`Sparkline` components. Fonts via `next/font/google` (Space Grotesk, Inter).
- Storage bucket `recipes` (private, household folder, signed URLs; external thumbnails can stay as URLs). Video frames are made on the phone (HTML `<video>` + `<canvas>`), never uploaded as video.
- Jobs: no new Vercel cron (Hobby allows one a day). `/api/cron/game` is called hourly by pg_cron through the existing `scripts/setup-reminder-cron.sh` (same Vault secret).
- Claude: still Haiku under the $3 household cap; no web search. New calls only for recipe extraction, ingredient nutrition and recipe ideas. Planner, grocery list, swaps and the whole game are code.
- Game logic in `lib/game/` runs server-side next to the data writes, with an idempotency key per event.
