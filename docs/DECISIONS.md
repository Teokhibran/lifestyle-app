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
