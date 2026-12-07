# Lifestyle app

A phone-first web app for food, training, groceries and a household budget, for individuals and the
people they share a home with. You send one quick message ("2 eggs, toast and a banana", a gym screenshot, a receipt
photo) and the app does the rest: nutrition estimates, totals against your targets, workout
progression, a weekly plan, one shared grocery list and spending against the budget.

**Live:** https://lifestyle-app-gules.vercel.app (sign-in is invite-only for now)

Built as the capstone project for the Full-stack App & AI Development course (Autumn 2026).

## The problem

I tracked meals, lifts, groceries and spending by hand: a weekly AI chat, a spreadsheet tracker and
CSV files that had to be synced. It worked, but it took a lot of daily effort and was easy to drop.
My goal was a slow, steady cut while building muscle, with the least daily effort.

**Solved looks like:** after a meal, a workout or a store trip, it takes one message on my phone to
record it. Totals, next workout targets, the week's plan and the grocery list are always up to date
for everyone in the household.

## What it does

- **Log (chat):** type or photograph what you ate, lifted, weighed or bought. Claude turns it into
  saved rows (item, calories, protein, cost) and replies with a short table and totals against target.
  Corrections like "that was 2 bowls" update the row. Several photos can go in one message.
- **Today:** calories, protein, fiber, sodium and more against your targets, plus spend this week.
- **Train:** this week's sessions, a set logger with a rest timer, log a workout from a screenshot in
  two taps, and automatic next targets (progression rules) for each lift.
- **Plan:** a personal plan board for each person, "Fill my week" from the cookbook, and one shared
  household grocery list built from everyone's boards, with prices and a total against the budget.
- **Cookbook:** a household cookbook with recipe imports from a link, YouTube, TikTok, Instagram, a
  video or a photo, per-person swaps, and a step-by-step cooking mode.
- **Progress:** weekly weight averages and lift charts. A weekly wrap summarizes the week.
- **Game layer:** levels, XP, streaks, quests, badges and habits for each person, plus a shared weekly
  boss and a reward shop for the household.
- **Phone-friendly:** installs on the iPhone Home Screen, works offline (messages wait and send when
  back online), and sends push reminders.

## Built with

| Part | Tool |
|---|---|
| Web app | Next.js 16 (App Router), React 19, TypeScript, Tailwind |
| Database, sign-in, photo storage | Supabase (Postgres, Auth, Storage) with Row Level Security on every table |
| AI | Anthropic Claude (Haiku), called only from the server, with a $3/month spending cap |
| Hosting | Vercel (every push to `main` deploys) |
| Tests | Vitest (130 unit tests for parsers, totals, week math, CSV, progression and the game rules) |

## Data model

39 tables in Postgres. The main associations:

- A **household** has many **members** (users). Recipes, grocery lists, pantry items, leftovers,
  bosses and the reward shop belong to the household.
- A **user** has many food **entries**, **workouts** (each with many **workout sets**), **messages**,
  **plan slots**, **quests**, **streaks** and **habits**, and one set of **settings** and **game state**.
- A **recipe** has many **ratings** and **plan slots**. **Exercises** have many **targets** and sets.
- **Users** and **achievements** are many-to-many through **user achievements**.

The full schema is in [`supabase/migrations/`](supabase/migrations) and
[`docs/03-data-model.md`](docs/03-data-model.md).

## Project layout

```
app/(app)/        screens: home, log, today, train, plan, cookbook, progress, shop, settings
app/api/          server routes (chat with Claude, imports, reminders, scheduled jobs)
lib/              app logic: totals, dates, progression, CSV, game rules, Claude prompts and tools
supabase/         SQL migrations
docs/             product spec, architecture, UI, build plan and decision log
```

## Run it locally

You need Node.js, a Supabase project and an Anthropic API key. The full setup is in
[`docs/09-setup-and-deploy.md`](docs/09-setup-and-deploy.md).

```bash
npm install
# create .env.local with the variables listed in docs/09-setup-and-deploy.md
npm run db:push     # apply the database migrations
npm run dev         # http://localhost:3000
```

Checks: `npm run test`, `npm run lint`, `npm run typecheck`, `npm run build`.

## How it was built

It was built in phases from a written spec (`docs/01` to `docs/11`): v1 covered logging, training,
planning, reminders and progress, and v2 added the game, the cookbook and the plan board. Every
choice made along the way is in [`docs/DECISIONS.md`](docs/DECISIONS.md).
