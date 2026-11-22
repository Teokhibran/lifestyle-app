-- Phase 1: every table from docs/03-data-model.md, plus the shared household
-- (groceries and the weekly food budget are shared by the two users, see docs/DECISIONS.md).
-- Every table has RLS. A row is visible only to its owner, and only when the
-- signed-in email is on the allow list (app_allowed_emails).

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Allow list mirrored from the ALLOWED_EMAILS env var (scripts/sync-allowed-emails.sh).
-- Clients cannot read or write it: RLS on, no policies.
create table public.app_allowed_emails (
  email text primary key check (email = lower(email))
);
alter table public.app_allowed_emails enable row level security;

create or replace function public.is_allowed()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.app_allowed_emails a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------------------------------------------------------------------------
-- Household (shared groceries + weekly budget)
-- ---------------------------------------------------------------------------

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Home',
  weekly_budget numeric,            -- in each viewer's base currency
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.my_household_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.household_id from public.household_members m where m.user_id = auth.uid();
$$;

-- Puts the caller in the household. The app has one home: the first user creates it,
-- the second joins it. Returns the household id.
create or replace function public.ensure_household()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  hid uuid;
begin
  if auth.uid() is null or not public.is_allowed() then
    raise exception 'not allowed';
  end if;

  select household_id into hid from public.household_members where user_id = auth.uid();
  if hid is not null then
    return hid;
  end if;

  perform pg_advisory_xact_lock(hashtext('ensure_household'));
  select id into hid from public.households order by created_at limit 1;
  if hid is null then
    insert into public.households (weekly_budget) values (60) returning id into hid;
  end if;
  insert into public.household_members (household_id, user_id) values (hid, auth.uid());
  return hid;
end;
$$;

-- ---------------------------------------------------------------------------
-- settings (one row per user)
-- ---------------------------------------------------------------------------

create table public.settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  timezone text not null default 'America/Chicago',
  currency text not null default 'USD',
  rates jsonb not null default '{}'::jsonb,
  kcal numeric,
  protein_g numeric,
  carbs_g numeric,
  fat_g numeric,
  fiber_g numeric,
  sodium_mg_max numeric,
  sat_fat_g_max numeric,
  goal_weight_kg numeric,
  start_weight_kg numeric,
  height_cm int,
  birth_year int,
  water_bottle_ml int,
  bottles_rest int,
  bottles_gym int,
  schedule jsonb not null default '{}'::jsonb,
  sessions_per_week int,
  cook_days text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- foods (saved foods)
-- ---------------------------------------------------------------------------

create table public.foods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug text not null,
  name text not null,
  serving text,
  aliases text[] not null default '{}',
  kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric, fiber_g numeric,
  sugar_g numeric, sat_fat_g numeric,
  sodium_mg numeric, potassium_mg numeric, calcium_mg numeric, iron_mg numeric,
  magnesium_mg numeric, zinc_mg numeric,
  vit_a_mcg numeric, vit_c_mg numeric, vit_d_mcg numeric, b12_mcg numeric, folate_mcg numeric,
  cost numeric,
  currency text,
  source_default text check (source_default in ('home', 'out')),
  times_used int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug)
);

-- ---------------------------------------------------------------------------
-- messages (the Log chat) — before entries/workouts because they point here
-- ---------------------------------------------------------------------------

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  date date not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null default '',
  image_path text,
  entry_ids uuid[] not null default '{}',
  workout_id uuid,
  tokens_in int,
  tokens_out int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index messages_user_week_idx on public.messages (user_id, week_start, created_at);

-- ---------------------------------------------------------------------------
-- entries (food, grocery, weight rows)
-- ---------------------------------------------------------------------------

create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id uuid references public.households (id) on delete set null, -- set on grocery rows
  date date not null,
  seq int not null default 0,
  legacy_id text,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack', 'grocery', 'weight')),
  item text not null,
  qty numeric,
  unit text,
  source text check (source in ('home', 'out', 'grocery')),
  cost numeric,
  currency text,
  kcal numeric, protein_g numeric, carbs_g numeric, fat_g numeric, fiber_g numeric,
  sugar_g numeric, sat_fat_g numeric,
  sodium_mg numeric, potassium_mg numeric, calcium_mg numeric, iron_mg numeric,
  magnesium_mg numeric, zinc_mg numeric,
  vit_a_mcg numeric, vit_c_mg numeric, vit_d_mcg numeric, b12_mcg numeric, folate_mcg numeric,
  notes text,
  approx boolean not null default false,
  food_id uuid references public.foods (id) on delete set null,
  message_id uuid references public.messages (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, legacy_id)
);
create index entries_user_date_idx on public.entries (user_id, date);
create index entries_user_date_seq_idx on public.entries (user_id, date, seq);
create index entries_household_date_idx on public.entries (household_id, date) where household_id is not null;

-- Grocery rows belong to the household; other rows never do.
create or replace function public.entries_set_household()
returns trigger
language plpgsql
as $$
begin
  if new.meal = 'grocery' then
    new.source = 'grocery';
    if new.household_id is null then
      new.household_id = public.my_household_id();
    end if;
  else
    new.household_id = null;
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Training
-- ---------------------------------------------------------------------------

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_type text not null check (session_type in ('push', 'pull', 'legs', 'upper', 'lower', 'cardio', 'other')),
  position int not null default 0,
  name text not null,
  aliases text[] not null default '{}',
  sets int,
  rep_min int,
  rep_max int,
  rep_note text,                    -- "each leg"
  substitutions text[] not null default '{}',
  notes text,
  step numeric,
  step_unit text,
  step_text text,                   -- "next dumbbell"
  per_side boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exercises_user_session_idx on public.exercises (user_id, session_type, position);

create table public.exercise_targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  as_of date not null,
  best_weight numeric,
  unit text,
  best_reps int,
  next_weight numeric,
  next_reps_text text,
  source text check (source in ('wrap', 'manual', 'log')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index exercise_targets_user_ex_idx on public.exercise_targets (user_id, exercise_id, as_of desc);

create table public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  session_type text not null check (session_type in ('push', 'pull', 'legs', 'upper', 'lower', 'cardio', 'other')),
  planned_type text,
  status text not null default 'done' check (status in ('done', 'skipped', 'moved')),
  duration_min int,
  raw_text text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workouts_user_date_idx on public.workouts (user_id, date);

alter table public.messages
  add constraint messages_workout_id_fkey foreign key (workout_id) references public.workouts (id) on delete set null;

create table public.workout_sets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid not null references public.workouts (id) on delete cascade,
  exercise_id uuid references public.exercises (id) on delete set null,
  exercise_name text not null,
  set_no int not null,
  weight numeric,
  unit text check (unit in ('lb', 'kg')),
  reps int,
  is_warmup boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index workout_sets_workout_idx on public.workout_sets (workout_id, set_no);
create index workout_sets_user_ex_idx on public.workout_sets (user_id, exercise_id);

-- ---------------------------------------------------------------------------
-- Blueprint, plans, summaries
-- ---------------------------------------------------------------------------

create table public.blueprint_sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null,
  title text not null,
  body_md text not null default '',
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, key)
);

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  stock_check jsonb,
  training jsonb,
  cooking jsonb,
  groceries jsonb,
  grocery_total numeric,
  budget numeric,
  notes_md text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create table public.week_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  avg_kcal numeric,
  avg_protein numeric,
  target_kcal numeric,
  target_protein numeric,
  spend numeric,
  budget numeric,
  avg_weight_kg numeric,
  prev_avg_weight_kg numeric,
  weigh_ins int,
  sessions_done int,
  sessions_planned int,
  low_nutrients jsonb,
  leftovers_md text,
  change_next_week_md text,
  summary_md text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, week_start)
);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'households', 'household_members', 'settings', 'foods', 'messages', 'entries',
    'exercises', 'exercise_targets', 'workouts', 'workout_sets',
    'blueprint_sections', 'plans', 'week_summaries'
  ]
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.set_updated_at()', t);
  end loop;
end;
$$;

create trigger entries_set_household before insert or update of meal, household_id on public.entries
  for each row execute function public.entries_set_household();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'settings', 'foods', 'messages', 'exercises', 'exercise_targets', 'workouts',
    'workout_sets', 'blueprint_sections', 'plans', 'week_summaries'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy own_rows on public.%I for all to authenticated
         using (user_id = auth.uid() and public.is_allowed())
         with check (user_id = auth.uid() and public.is_allowed())', t);
  end loop;
end;
$$;

-- entries: own rows, plus the household's grocery rows.
alter table public.entries enable row level security;
create policy entries_select on public.entries for select to authenticated
  using (public.is_allowed() and (user_id = auth.uid()
         or (household_id is not null and household_id = public.my_household_id())));
create policy entries_insert on public.entries for insert to authenticated
  with check (public.is_allowed() and user_id = auth.uid()
              and (household_id is null or household_id = public.my_household_id()));
create policy entries_update on public.entries for update to authenticated
  using (public.is_allowed() and (user_id = auth.uid()
         or (household_id is not null and household_id = public.my_household_id())))
  with check (public.is_allowed()
              and (household_id is null or household_id = public.my_household_id())
              and (user_id = auth.uid() or household_id is not null));
create policy entries_delete on public.entries for delete to authenticated
  using (public.is_allowed() and (user_id = auth.uid()
         or (household_id is not null and household_id = public.my_household_id())));

-- households: members can read and set the budget.
alter table public.households enable row level security;
create policy households_select on public.households for select to authenticated
  using (public.is_allowed() and id = public.my_household_id());
create policy households_update on public.households for update to authenticated
  using (public.is_allowed() and id = public.my_household_id())
  with check (public.is_allowed() and id = public.my_household_id());

alter table public.household_members enable row level security;
create policy household_members_select on public.household_members for select to authenticated
  using (public.is_allowed() and household_id = public.my_household_id());

-- ---------------------------------------------------------------------------
-- Household food spend: groceries + every member's food bought out.
-- Returns totals per currency only, so members never see each other's rows.
-- ---------------------------------------------------------------------------

create or replace function public.household_spend(p_from date, p_to date)
returns table (kind text, currency text, total numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select case when e.meal = 'grocery' then 'grocery' else 'out' end as kind,
         e.currency,
         sum(e.cost) as total
  from public.entries e
  where public.is_allowed()
    and e.date between p_from and p_to
    and e.cost is not null
    and (
      (e.meal = 'grocery' and e.household_id = public.my_household_id())
      or (e.meal <> 'grocery' and e.source = 'out' and e.user_id in (
            select m.user_id from public.household_members m
            where m.household_id = public.my_household_id()))
      or (public.my_household_id() is null and e.user_id = auth.uid()
          and (e.meal = 'grocery' or e.source = 'out'))
    )
  group by 1, 2;
$$;

revoke all on function public.ensure_household() from public, anon;
revoke all on function public.household_spend(date, date) from public, anon;
grant execute on function public.ensure_household() to authenticated;
grant execute on function public.household_spend(date, date) to authenticated;
