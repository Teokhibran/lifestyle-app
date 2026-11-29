-- Phase 11: plan board (docs/11, docs/03 v2). Slots are personal; batches, pantry and the grocery list are household.

create table public.cook_batches (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id() references public.households (id) on delete cascade,
  week_start date not null,
  recipe_id uuid references public.recipes (id) on delete set null,
  cook_date date,
  portions_planned numeric not null default 0,
  portions_made numeric,
  cooked_by uuid references auth.users (id),
  cooked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.meal_plan_slots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  date date not null,
  slot text not null check (slot in ('breakfast','lunch','dinner','snack')),
  position int not null default 0,
  kind text not null check (kind in ('recipe','free_food','eat_out','leftover','custom')),
  recipe_id uuid references public.recipes (id) on delete set null,
  servings numeric not null default 1,
  batch_id uuid references public.cook_batches (id) on delete set null,
  leftover_id uuid references public.leftovers (id) on delete set null,
  label text,
  est jsonb not null default '{}'::jsonb,
  locked boolean not null default false,
  eaten_entry_id uuid references public.entries (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index meal_plan_slots_user_week_idx on public.meal_plan_slots (user_id, week_start, date);

create table public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id() references public.households (id) on delete cascade,
  name text not null,
  state text not null default 'full' check (state in ('full','some','low','gone')),
  source text not null default 'manual' check (source in ('receipt','stock_check','grocery_tick','manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, name)
);

create table public.grocery_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id() references public.households (id) on delete cascade,
  week_start date not null,
  items jsonb not null default '[]'::jsonb,
  total numeric,
  budget numeric,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, week_start)
);

do $$
declare t text;
begin
  foreach t in array array['cook_batches','meal_plan_slots','pantry_items','grocery_lists'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['cook_batches','pantry_items','grocery_lists'] loop
    execute format('create policy household_rows on public.%I for all to authenticated using (household_id = public.my_household_id() and public.is_allowed()) with check (household_id = public.my_household_id() and public.is_allowed())', t);
  end loop;
end $$;

create policy own_rows on public.meal_plan_slots for all to authenticated
  using (user_id = auth.uid() and public.is_allowed())
  with check (user_id = auth.uid() and public.is_allowed());

-- Both boards feed one grocery list: planned recipe portions for the week from every household member.
-- Recipe ids and servings only (no food log, nutrients or weight).
create or replace function public.household_plan_recipes(p_week date)
returns table (user_id uuid, display_name text, recipe_id uuid, servings numeric)
language sql stable security definer set search_path = public as $$
  select s.user_id,
         coalesce(nullif(trim(st.display_name), ''), initcap(split_part(split_part(u.email, '@', 1), '.', 1))),
         s.recipe_id, sum(s.servings)
  from public.meal_plan_slots s
  join public.household_members hm on hm.user_id = s.user_id and hm.household_id = public.my_household_id()
  join auth.users u on u.id = s.user_id
  left join public.settings st on st.user_id = s.user_id
  where public.is_allowed() and s.week_start = p_week and s.kind = 'recipe' and s.recipe_id is not null and s.batch_id is null
  group by s.user_id, st.display_name, u.email, s.recipe_id
  union all
  -- A batch is bought once for all its planned portions, whoever's boards they're on.
  select null::uuid, 'batch', b.recipe_id, b.portions_planned
  from public.cook_batches b
  where public.is_allowed() and b.household_id = public.my_household_id() and b.week_start = p_week and b.recipe_id is not null;
$$;
revoke all on function public.household_plan_recipes(date) from public, anon;
grant execute on function public.household_plan_recipes(date) to authenticated;
