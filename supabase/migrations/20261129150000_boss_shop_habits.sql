-- Phase 12: weekly household boss, reward shop, custom habits (docs/10, docs/03 v2).

create table public.bosses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  week_start date not null,
  name text not null,
  damage jsonb not null default '{}'::jsonb,
  by_user jsonb not null default '{}'::jsonb,
  result text check (result in ('win','lose')),
  settled_at timestamptz,
  loot jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (household_id, week_start)
);

create table public.shop_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id() references public.households (id) on delete cascade,
  title text not null,
  icon text,
  price_coins int not null check (price_coins > 0),
  added_by uuid not null default auth.uid() references auth.users (id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  shop_item_id uuid references public.shop_items (id) on delete set null,
  title text not null,
  user_id uuid not null references auth.users (id),
  at timestamptz not null default now(),
  coins int not null
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  icon text,
  schedule jsonb not null default '{"type":"daily"}'::jsonb,
  xp int not null default 15 check (xp between 0 and 200),
  stat_key text check (stat_key in ('str','end','nut','dis','chef','gold')),
  check_type text not null default 'tap' check (check_type in ('tap','number')),
  target_number numeric,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  value numeric,
  created_at timestamptz not null default now(),
  unique (habit_id, date)
);

do $$
declare t text;
begin
  foreach t in array array['bosses','shop_items','habits'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
  foreach t in array array['bosses','shop_items','purchases','habits','habit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

-- Bosses and purchases: both members read; only server code writes (damage, settling, coin spends).
create policy household_read on public.bosses for select to authenticated using (household_id = public.my_household_id() and public.is_allowed());
create policy household_read on public.purchases for select to authenticated using (household_id = public.my_household_id() and public.is_allowed());
grant select on public.bosses, public.purchases to authenticated;

-- Shop items: either person adds and edits rewards.
create policy household_rows on public.shop_items for all to authenticated
  using (household_id = public.my_household_id() and public.is_allowed())
  with check (household_id = public.my_household_id() and public.is_allowed());
grant select, insert, update, delete on public.shop_items to authenticated;

-- Habits and their logs are personal; logs are written by the server (they pay XP).
create policy own_rows on public.habits for all to authenticated
  using (user_id = auth.uid() and public.is_allowed()) with check (user_id = auth.uid() and public.is_allowed());
grant select, insert, update, delete on public.habits to authenticated;
create policy own_read on public.habit_logs for select to authenticated using (user_id = auth.uid() and public.is_allowed());
grant select on public.habit_logs to authenticated;

-- Partner chip now includes their boss hits for the given week (counts only).
drop function if exists public.household_players();
create or replace function public.household_players(p_week date default null)
returns table (user_id uuid, display_name text, level int, title text, avatar jsonb, streaks jsonb, boss_damage int)
language sql stable security definer set search_path = public as $$
  select hm.user_id,
         coalesce(nullif(trim(s.display_name), ''), initcap(split_part(split_part(u.email, '@', 1), '.', 1))),
         coalesce(g.level, 1), coalesce(g.title, 'Rookie'), coalesce(g.avatar, '{}'::jsonb),
         coalesce((select jsonb_object_agg(st.kind, st.current) from public.streaks st where st.user_id = hm.user_id and st.kind in ('log','protein','training')), '{}'::jsonb),
         (select (b.by_user -> hm.user_id::text ->> 'hits')::int from public.bosses b
            where b.household_id = hm.household_id and b.week_start = p_week)
  from public.household_members hm
  join auth.users u on u.id = hm.user_id
  left join public.settings s on s.user_id = hm.user_id
  left join public.game_state g on g.user_id = hm.user_id
  where public.is_allowed()
    and hm.household_id = public.my_household_id()
    and (hm.user_id = auth.uid() or coalesce(s.show_game_to_partner, true));
$$;
revoke all on function public.household_players(date) from public, anon;
grant execute on function public.household_players(date) to authenticated;
