-- Phase 5: week planning.

-- Which mode a Log message belongs to (log, start_week, wrap, blueprint), so planning chats are labelled.
alter table public.messages add column mode text not null default 'log'
  check (mode in ('log', 'stock_check', 'start_week', 'wrap', 'blueprint'));

-- Blueprint proposals: nothing changes until the user approves.
create table public.blueprint_proposals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  settings_patch jsonb not null default '{}'::jsonb,
  exercises jsonb not null default '[]'::jsonb,
  blueprint_sections jsonb not null default '[]'::jsonb,
  summary_md text not null default '',
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index blueprint_proposals_user_idx on public.blueprint_proposals (user_id, status, created_at desc);

create trigger blueprint_proposals_updated_at before update on public.blueprint_proposals
  for each row execute function public.set_updated_at();

alter table public.blueprint_proposals enable row level security;
create policy own_rows on public.blueprint_proposals for all to authenticated
  using (user_id = auth.uid() and public.is_allowed())
  with check (user_id = auth.uid() and public.is_allowed());

grant select, insert, update, delete on public.blueprint_proposals to authenticated;
grant all on public.blueprint_proposals to service_role;
