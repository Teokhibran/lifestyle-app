# Lifestyle app: start here

Phone app (Home Screen web app) for food, training, groceries and budget, used by Teo and his wife. Live at https://lifestyle-app-gules.vercel.app.

- **v1 (done, Phases 0-6):** Log chat with Claude (Haiku, $3/month cap), Today, Train, Plan (start week / wrap / blueprint), Progress charts, receipts, reminders, offline sending, shared household budget.
- **v2 (next, Phases 7-12):** game layer (levels, quests, streaks, shared weekly boss and reward shop), household cookbook with imports from links, videos and photos, a plan board per person with one shared grocery list, and a bright, playful game look (look B). Start with `docs/00-whats-new-v2.md`. Mockup: `docs/mockup/` (live canvas link in its README).

## Docs
```
CLAUDE.md                        rules for Claude Code
docs/00-whats-new-v2.md          what v2 changes
docs/01-product.md … 09          v1 spec, with v2 sections added at the end of each
docs/10-gamification.md          XP, stats, streaks, quests, boss, shop, badges, habits
docs/11-recipes-and-planning.md  cookbook, imports, cooking mode, plan board, groceries
docs/mockup/                     5 phone screens (look and feel)
docs/DECISIONS.md                every choice made while building (newest last)
```

## Prompts for Claude Code
First v2 session:
```
Read CLAUDE.md, docs/00-whats-new-v2.md, docs/10, docs/11, docs/06 and docs/mockup/, then the v2 sections at the end of docs/03, 04, 05 and 08. List anything that clashes with the code as built or with docs/DECISIONS.md, then do Phase 7. Stop when its checks pass and tell me what to test on my iPhone.
```
Each phase after that (new session):
```
Read CLAUDE.md and docs/ (v2 parts and DECISIONS). Phase [N-1] is done and tested on my phone. Do Phase [N] of docs/08-build-plan.md. Ask before anything that costs money or changes the schema beyond the docs. Stop when the checks pass and tell me what to test.
```
