#!/usr/bin/env bash
# Schedules the database jobs that call the live app: /api/cron/reminders every 15 minutes and
# /api/cron/cleanup (photos older than 90 days) once a day at 09:00 UTC (3 a.m. in Chicago), and
# /api/cron/game once a day at 09:05 UTC (3-4 a.m. in Chicago): closes yesterday's game day for both people.
# It sends nothing; Home also closes the day on first open if this hasn't run.
# The secret (CRON_SECRET in .env.local, same value as in Vercel) is kept in Supabase Vault, not in the job.
# Safe to re-run: replaces the secret and the job. Usage: ./scripts/setup-reminder-cron.sh [app url]
set -euo pipefail
cd "$(dirname "$0")/.."

get() { grep -E "^$1=" .env.local | head -1 | cut -d= -f2-; }
DB_URL="$(get SUPABASE_DB_URL)"
SECRET="$(get CRON_SECRET)"
APP="${1:-https://lifestyle-app-gules.vercel.app}"
[ -n "$DB_URL" ] || { echo "SUPABASE_DB_URL missing in .env.local" >&2; exit 1; }
[ -n "$SECRET" ] || { echo "CRON_SECRET missing in .env.local" >&2; exit 1; }

psql "$DB_URL" -v ON_ERROR_STOP=1 -q -v secret="$SECRET" -v url="$APP/api/cron/reminders" -v cleanup_url="$APP/api/cron/cleanup" -v game_url="$APP/api/cron/game?all=1" <<'SQL'
begin;
select vault.update_secret(id, :'secret') from vault.secrets where name = 'lifestyle_cron_secret';
select vault.create_secret(:'secret', 'lifestyle_cron_secret', 'Bearer token for /api/cron/reminders')
where not exists (select 1 from vault.secrets where name = 'lifestyle_cron_secret');

select cron.unschedule(jobid) from cron.job where jobname in ('lifestyle-reminders', 'lifestyle-photo-cleanup', 'lifestyle-game');
select cron.schedule(
  'lifestyle-reminders',
  '*/15 * * * *',
  format(
    $job$select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'lifestyle_cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 25000
    )$job$,
    :'url'
  )
);
select cron.schedule(
  'lifestyle-photo-cleanup',
  '0 9 * * *',
  format(
    $job$select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'lifestyle_cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    )$job$,
    :'cleanup_url'
  )
);
select cron.schedule(
  'lifestyle-game',
  '5 9 * * *',
  format(
    $job$select net.http_post(
      url := %L,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'lifestyle_cron_secret')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000
    )$job$,
    :'game_url'
  )
);
commit;
select jobname, schedule, active from cron.job where jobname like 'lifestyle-%' order by jobname;
SQL
echo "Scheduled for $APP: reminders every 15 minutes, photo cleanup daily, game day close daily."
