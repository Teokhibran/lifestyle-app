#!/usr/bin/env bash
# Copies ALLOWED_EMAILS from .env.local into the database allow list (public.app_allowed_emails),
# which RLS checks on every table. Run after changing ALLOWED_EMAILS.
# Needs SUPABASE_DB_URL in .env.local (Supabase → Connect → Session pooler).
set -euo pipefail
cd "$(dirname "$0")/.."

get() { grep -E "^$1=" .env.local | head -1 | cut -d= -f2-; }
DB_URL="$(get SUPABASE_DB_URL)"
EMAILS="$(get ALLOWED_EMAILS)"
[ -n "$DB_URL" ] || { echo "SUPABASE_DB_URL missing in .env.local" >&2; exit 1; }
[ -n "$EMAILS" ] || { echo "ALLOWED_EMAILS missing in .env.local" >&2; exit 1; }

psql "$DB_URL" -v ON_ERROR_STOP=1 -q -v emails="$EMAILS" <<'SQL'
begin;
delete from public.app_allowed_emails;
insert into public.app_allowed_emails (email)
select distinct lower(trim(e)) from unnest(string_to_array(:'emails', ',')) e where trim(e) <> '';
select count(*) || ' allowed emails' from public.app_allowed_emails;
commit;
SQL
