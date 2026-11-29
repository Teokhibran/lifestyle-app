# 09 Setup and deploy

## 1. Accounts (once, ~20 minutes)
1. **GitHub**: new private repo `lifestyle-app`.
2. **Supabase** (supabase.com): new project, region near you (US East now; you can't move it later, that's fine). Note the Project URL, anon key, service role key (Settings → API). Under Authentication → Providers, keep Email on, turn off "Confirm email" if you want faster magic links; under URL Configuration add your Vercel URL and `http://localhost:3000` as redirect URLs. Create a private Storage bucket `receipts`.
3. **Anthropic API** (console.anthropic.com): create an API key. Add a small prepaid balance and set a monthly spend limit (e.g. $10) so a bug can't run up a bill. This is separate from your Claude subscription.
4. **Vercel** (vercel.com): sign in with GitHub, import the repo. Set the environment variables below. Every push to `main` deploys.

## 2. Environment variables
`.env.local` (local) and Vercel → Settings → Environment Variables:
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server only; used for import and migrations
ANTHROPIC_API_KEY=                # server only
ANTHROPIC_MODEL=claude-sonnet-5-5
ALLOWED_EMAILS=you@example.com,partner@example.com
NEXT_PUBLIC_APP_URL=https://<project>.vercel.app
SUPABASE_DB_URL=                  # local only: Supabase → Connect → Session pooler URI (with password)
```

### Adding the second person
1. Supabase → Authentication → Users → Add user (email + password).
2. Add the email to `ALLOWED_EMAILS` in `.env.local` and in Vercel (then redeploy).
3. Run `./scripts/sync-allowed-emails.sh` (copies the list into the database allow list that RLS checks).
4. They sign in once; the app puts them in the shared household (groceries + weekly budget).

## 3. Local run
```
npm install
npx supabase login            # optional: for `supabase db push`
npm run db:push               # applies supabase/migrations/* using SUPABASE_DB_URL
./scripts/sync-allowed-emails.sh   # after changing ALLOWED_EMAILS
npm run dev                   # http://localhost:3000
```
To test on the phone locally: `npm run dev -- -H 0.0.0.0`, open `http://<laptop-ip>:3000` on the same Wi-Fi (PWA install needs HTTPS, so use the Vercel URL for that).

## 4. Deploy
Push to `main`. Vercel builds. Apply new migrations to Supabase before or right after the deploy that needs them.

## 5. Install on iPhone
Open the Vercel URL in **Safari** (not Chrome) → Share → **Add to Home Screen**. Log in once by email link; the session persists. Camera and photo library work from the composer button.

## 6. Keep it running
- Supabase free projects pause after about a week without requests. Opening the app wakes it (takes ~30 s). Phase 6 can add a daily ping (Vercel cron hitting `/api/health`).
- Watch Anthropic usage in Settings → Usage and in the console for the first two weeks.
- Back up: Settings → Export CSV (all) once a month, or rely on Supabase's daily backups (paid plans) — for one user, the CSV is enough.

## 7. When you move
- NY (Dec): nothing changes.
- Barcelona (Jan): Settings → currency EUR, timezone Europe/Madrid, lift units kg; then Blueprint for the new gym and stores. Old USD rows stay USD and convert via `rates`.

## Claude API key
Get a key at https://console.anthropic.com/settings/keys, then run `./scripts/set-anthropic-key.sh`. It asks for the key without showing it and saves it in `.env.local` and in Vercel (production and preview). Push or redeploy so production picks it up. Without a key the Log answers "Claude isn't set up yet".

## Blueprint notes
`python3 scripts/seed-blueprint.py | psql "$SUPABASE_DB_URL"` loads `docs/seed/blueprint-*.md` into the first allowed user's `blueprint_sections` (safe to re-run). Pass an email to load it for someone else.

## Training program
`python3 scripts/seed-training.py | psql "$SUPABASE_DB_URL"` loads the program and Current numbers from docs/07 for the first allowed user (pass an email for someone else). It replaces the program and the seeded Nov 15 targets; logged workouts stay. After that, edit the program in Settings → Program.

## Reminders (push)
Keys live in `.env.local` and Vercel: `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET`. `./scripts/setup-reminder-cron.sh` schedules the database jobs (pg_cron + pg_net): `/api/cron/reminders` every 15 minutes and `/api/cron/cleanup` (photos older than 90 days) daily at 09:00 UTC; the secret is kept in Supabase Vault. Re-run it if `CRON_SECRET` or the app URL changes. Each person turns notifications on in Settings → Reminders, from the Home Screen app.

## iOS Shortcut "Save to Lifestyle" (v2, for importing recipes from any app)
1. Shortcuts app → **+** → name it "Save to Lifestyle".
2. Settings (i) → turn on **Show in Share Sheet**; accepted types: URLs and Text.
3. Actions: **Get URLs from Input** → **URL Encode** → **Text**: `https://lifestyle-app-gules.vercel.app/api/import-share?url=` + the encoded URL → **Open URLs**.
4. Test: TikTok / YouTube / Safari → Share → Save to Lifestyle → the import screen opens with the link.
If it opens in Safari instead of the Home Screen app, that's an iOS limit; it still works once signed in there too.

## Game job (v2)
`./scripts/setup-reminder-cron.sh` also schedules `lifestyle-game` hourly → `/api/cron/game` (re-run the script after Phase 8 deploys).
