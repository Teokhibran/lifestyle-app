# Lifestyle app: start here

This folder is the full spec for turning the "Healthy Lifestyle" Claude project into an app that runs on your iPhone. Hand the whole folder to Claude Code and work through `docs/08-build-plan.md` one phase at a time.

## What the app is
Same system as today, one screen instead of one chat per week:
- You type what you ate, what you lifted, your weight, or send a receipt photo. The app's Claude call turns it into rows and replies with a small table and today's totals, like now.
- Data lives in a database instead of the Eats Tracker artifact and blueprint.md. No more `sync` or `continue week`.
- `start week`, `wrap` and `blueprint` are buttons.
- Workouts are stored too (today they only live in blueprint.md and Hevy).

## Decisions already made (change them if you disagree)
| Decision | Why |
|---|---|
| Web app installed to the home screen (PWA), not a native iOS app | No Mac, Xcode or $99 Apple developer account. Works from Safari "Add to Home Screen". Camera and photos still work. |
| Next.js + TypeScript + Tailwind | Claude Code builds this stack reliably. One repo for UI and API. |
| Supabase (Postgres + login + photo storage), free tier | Real database, free for one user, simple login by email link. |
| Vercel hosting, free tier | Push to GitHub, it deploys. You get a `*.vercel.app` URL. |
| Anthropic API for the Claude calls, model `claude-sonnet-5-5` by default | The app needs its own API key. Your Claude subscription (used by Claude Code) does not cover API calls. Expect a few dollars a month at your volume; check the console. |
| Single user: only your email can log in | Keeps auth and data rules simple. |
| Phone first; desktop just gets a narrower page | You use this on your phone. |

## Files
```
START-HERE.md                 this file
CLAUDE.md                     rules for Claude Code in the repo (copy to repo root)
docs/01-product.md            what it does, screens, user flows
docs/02-architecture.md       stack, hosting, PWA, security, costs
docs/03-data-model.md         database tables (Postgres / Supabase)
docs/04-claude-integration.md system prompt, tools, command prompts
docs/05-api.md                server endpoints
docs/06-ui.md                 screens, components, phone layout rules
docs/07-migration.md          moving your existing tracker data and blueprint in
docs/08-build-plan.md         phases, what "done" means for each
docs/09-setup-and-deploy.md   accounts, env vars, running it, installing on iPhone
```

## How to start with Claude Code
1. Make an empty GitHub repo (e.g. `lifestyle-app`), clone it, copy this folder's contents in (`CLAUDE.md` at the root, `docs/` as is).
2. Create the Supabase project and Anthropic API key (`docs/09-setup-and-deploy.md`, section 1). Put the keys in `.env.local`.
3. Open Claude Code in the repo and say: "Read CLAUDE.md and docs/. Do Phase 0 of docs/08-build-plan.md. Stop when its acceptance checks pass."
4. Repeat per phase. Test each phase on your phone before the next.
