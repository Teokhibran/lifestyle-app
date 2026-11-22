-- Phase 6: push reminders (weigh-in, Start week, cook days).

-- Reminder choices per person. Times are local (settings.timezone).
alter table public.settings add column reminders jsonb not null default
  '{"weigh_in": {"on": true, "time": "07:30"}, "start_week": {"on": true, "day": "sat", "time": "10:00"}, "cook": {"on": true, "time": "16:00"}}'::jsonb;

-- One row per phone that allowed notifications.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- What was sent, so each reminder goes out at most once per local day.
create table public.reminder_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  local_date date not null,
  sent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, local_date)
);

create trigger push_subscriptions_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();
create trigger reminder_log_updated_at before update on public.reminder_log
  for each row execute function public.set_updated_at();

alter table public.push_subscriptions enable row level security;
alter table public.reminder_log enable row level security;
create policy own_rows on public.push_subscriptions for all to authenticated
  using (user_id = auth.uid() and public.is_allowed())
  with check (user_id = auth.uid() and public.is_allowed());
create policy own_rows on public.reminder_log for all to authenticated
  using (user_id = auth.uid() and public.is_allowed())
  with check (user_id = auth.uid() and public.is_allowed());

grant select, insert, update, delete on public.push_subscriptions, public.reminder_log to authenticated;
grant all on public.push_subscriptions, public.reminder_log to service_role;

-- The scheduler: the database calls the app every 15 minutes (job set up by scripts/setup-reminder-cron.sh,
-- which holds the secret, so it isn't in this file).
create extension if not exists pg_cron;
create extension if not exists pg_net;
