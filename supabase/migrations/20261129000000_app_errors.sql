-- Failed Claude calls, kept 30 days, so an error the user saw ("Try again") can be traced later
-- (Vercel Hobby keeps server logs for 30 minutes only). No message text or food details: just what failed.
create table public.app_errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  route text not null,
  status int,
  message text not null,
  detail text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index app_errors_created_idx on public.app_errors (created_at desc);

create trigger app_errors_updated_at before update on public.app_errors
  for each row execute function public.set_updated_at();

alter table public.app_errors enable row level security;
create policy own_insert on public.app_errors for insert to authenticated
  with check (user_id = auth.uid() and public.is_allowed());
create policy own_select on public.app_errors for select to authenticated
  using (user_id = auth.uid() and public.is_allowed());

grant select, insert on public.app_errors to authenticated;
grant all on public.app_errors to service_role;
