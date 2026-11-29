-- Phase 8: game core (docs/10, docs/03 v2). Personal tables. People can read their own rows;
-- only server code (lib/game/*, service role) writes them, so the phone can't award itself XP.

create table public.game_state (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  level int not null default 1,
  xp_total int not null default 0,
  xp_into_level int not null default 0,
  coins int not null default 0,
  title text not null default 'Rookie',
  avatar jsonb not null default '{"preset": 0, "color": "#22C55E", "gear": ["headband"]}'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  stats_updated_at timestamptz,
  last_closed_date date,
  level_seen int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.game_config (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  xp_table jsonb not null default '{}'::jsonb,
  level_curve jsonb not null default '{}'::jsonb,
  titles jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.xp_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(),
  date date not null,
  kind text not null,
  xp int not null default 0,
  coins int not null default 0,
  ref_table text,
  ref_id text not null,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, kind, ref_id, date)
);
create index xp_events_user_date_idx on public.xp_events (user_id, date);

create table public.streaks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  current int not null default 0,
  best int not null default 0,
  shields int not null default 0,
  last_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, kind)
);

create table public.quests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  key text not null,
  title text not null,
  target jsonb not null default '{}'::jsonb,
  progress numeric not null default 0,
  done_at timestamptz,
  xp int not null default 0,
  coins int not null default 0,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date, key)
);

create table public.achievements (
  key text primary key,
  title text not null,
  description text not null,
  hint text,
  icon text,
  xp int not null default 0,
  coins int not null default 0,
  rule jsonb not null default '{}'::jsonb,
  position int not null default 0
);

create table public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  achievement_key text not null references public.achievements (key),
  unlocked_at timestamptz not null default now(),
  unique (user_id, achievement_key)
);

create table public.day_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null,
  xp int not null default 0,
  quests_done int not null default 0,
  rings jsonb not null default '{}'::jsonb,
  line text,
  seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

do $$
declare t text;
begin
  foreach t in array array['game_state','game_config','streaks','quests'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
  foreach t in array array['game_state','game_config','xp_events','streaks','quests','user_achievements','day_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy own_read on public.%I for select to authenticated using (user_id = auth.uid() and public.is_allowed())', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

alter table public.achievements enable row level security;
create policy read_all on public.achievements for select to authenticated using (public.is_allowed());
grant select on public.achievements to authenticated;
grant all on public.achievements to service_role;

-- Atomic XP/coin add (service role only); level and title are derived in lib/game/levels.ts.
create or replace function public.game_add(p_user uuid, p_xp int, p_coins int)
returns public.game_state language plpgsql security definer set search_path = public as $$
declare r public.game_state;
begin
  insert into public.game_state (user_id) values (p_user) on conflict (user_id) do nothing;
  update public.game_state set xp_total = xp_total + p_xp, coins = coins + p_coins
  where user_id = p_user returning * into r;
  return r;
end $$;
revoke all on function public.game_add(uuid, int, int) from public, anon, authenticated;
grant execute on function public.game_add(uuid, int, int) to service_role;

-- Partner info for the game: name, level, title, avatar, streak counts. Never food or weight.
-- The other person shows only if they allow it (settings.show_game_to_partner).
create or replace function public.household_players()
returns table (user_id uuid, display_name text, level int, title text, avatar jsonb, streaks jsonb, boss_damage int)
language sql stable security definer set search_path = public as $$
  select hm.user_id,
         coalesce(nullif(trim(s.display_name), ''), initcap(split_part(split_part(u.email, '@', 1), '.', 1))),
         coalesce(g.level, 1), coalesce(g.title, 'Rookie'), coalesce(g.avatar, '{}'::jsonb),
         coalesce((select jsonb_object_agg(st.kind, st.current) from public.streaks st where st.user_id = hm.user_id), '{}'::jsonb),
         null::int
  from public.household_members hm
  join auth.users u on u.id = hm.user_id
  left join public.settings s on s.user_id = hm.user_id
  left join public.game_state g on g.user_id = hm.user_id
  where public.is_allowed()
    and hm.household_id = public.my_household_id()
    and (hm.user_id = auth.uid() or coalesce(s.show_game_to_partner, true));
$$;
revoke all on function public.household_players() from public, anon;
grant execute on function public.household_players() to authenticated;

insert into public.achievements (key, title, description, hint, icon, xp, coins, rule, position) values
  ('first_blood', 'First Blood', 'Logged your first meal in the game.', 'Log any meal', 'utensils', 20, 5, '{"type":"meals","n":1}', 1),
  ('iron_will', 'Iron Will', '7-day log streak.', 'Log breakfast, lunch and dinner 7 days in a row', 'flame', 100, 20, '{"type":"streak","kind":"log","n":7}', 2),
  ('protein_pro', 'Protein Pro', '14 days at your protein target.', 'Hit protein on 14 days', 'beef', 100, 20, '{"type":"protein_days","n":14}', 3),
  ('leg_day_survivor', 'Leg Day Survivor', '4 weeks with every legs/lower session done.', 'Do every legs and lower day for 4 weeks', 'footprints', 150, 30, '{"type":"leg_weeks","n":4}', 4),
  ('chef', 'Chef', '10 recipes cooked.', 'Cook 10 recipes from the cookbook', 'chef-hat', 100, 20, '{"type":"cooked","n":10}', 5),
  ('recipe_hunter', 'Recipe Hunter', '10 recipes saved.', 'Save 10 recipes', 'book-open', 80, 15, '{"type":"recipes_saved","n":10}', 6),
  ('video_chef', 'Video Chef', 'Saved a recipe from a video.', 'Import a recipe from YouTube, TikTok, Instagram or a video', 'clapperboard', 40, 10, '{"type":"video_recipe","n":1}', 7),
  ('budget_boss', 'Budget Boss', '4 household weeks under budget.', 'Stay under the food budget 4 weeks', 'piggy-bank', 120, 25, '{"type":"budget_weeks","n":4}', 8),
  ('pr_machine', 'PR Machine', '10 personal records.', 'Set 10 PRs', 'trophy', 120, 25, '{"type":"prs","n":10}', 9),
  ('bench_100', 'Bench 100', 'Bench pressed 100 lb.', 'Bench 100 lb', 'dumbbell', 60, 10, '{"type":"lift","match":"bench","lb":100}', 10),
  ('bench_135', 'Bench 135', 'Bench pressed 135 lb.', 'Bench 135 lb', 'dumbbell', 100, 20, '{"type":"lift","match":"bench","lb":135}', 11),
  ('bench_185', 'Bench 185', 'Bench pressed 185 lb.', 'Bench 185 lb', 'dumbbell', 200, 40, '{"type":"lift","match":"bench","lb":185}', 12),
  ('pullup_unassisted', 'Pull-up Unassisted', 'A pull-up with no assistance.', 'Do an unassisted pull-up', 'arrow-up', 150, 30, '{"type":"pullup"}', 13),
  ('minus_1', '-1 kg', 'Weekly average down 1 kg from your start.', 'Weekly average 1 kg below where you started', 'trending-down', 80, 15, '{"type":"weight_drop","kg":1}', 14),
  ('minus_3', '-3 kg', 'Weekly average down 3 kg from your start.', 'Weekly average 3 kg below where you started', 'trending-down', 150, 30, '{"type":"weight_drop","kg":3}', 15),
  ('minus_5', '-5 kg', 'Weekly average down 5 kg from your start.', 'Weekly average 5 kg below where you started', 'trending-down', 250, 50, '{"type":"weight_drop","kg":5}', 16),
  ('goal_weight', 'Goal Weight', 'Weekly average at your goal weight.', 'Reach your goal weight (weekly average)', 'flag', 400, 80, '{"type":"goal_weight"}', 17),
  ('explorer', 'Explorer', 'Trained in 3 cities.', 'Train in 3 different cities', 'map', 100, 20, '{"type":"cities","n":3}', 18),
  ('team_kill', 'Team Kill', '5 bosses beaten together.', 'Beat 5 weekly bosses with your partner', 'swords', 200, 40, '{"type":"bosses","n":5}', 19)
on conflict (key) do nothing;
