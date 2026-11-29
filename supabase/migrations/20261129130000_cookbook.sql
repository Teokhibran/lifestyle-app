-- Phase 10: household cookbook (docs/11, docs/03 v2). Recipes, imports and leftovers belong to the household;
-- ratings are personal.

create table public.recipes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id() references public.households (id) on delete cascade,
  added_by uuid not null default auth.uid() references auth.users (id),
  title text not null,
  photo_path text,
  photo_url text,
  source_type text not null default 'manual' check (source_type in ('link','youtube','tiktok','instagram','video','photo','claude','manual','log','seed')),
  source_url text,
  servings numeric not null default 1 check (servings > 0),
  prep_min int,
  cook_min int,
  tags text[] not null default '{}',
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  per_serving jsonb not null default '{}'::jsonb,
  changes jsonb not null default '[]'::jsonb,
  numbers_pending boolean not null default false,
  times_cooked int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipes_household_idx on public.recipes (household_id, archived, created_at desc);

create table public.recipe_ratings (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rating int check (rating between 1 and 5),
  is_favourite boolean not null default false,
  notes text,
  my_version jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipe_id, user_id)
);

create table public.recipe_imports (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id() references public.households (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id),
  input_type text not null,
  input jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','fetching','extracting','adapting','done','failed','needs_media')),
  step_text text,
  recipe_draft jsonb,
  recipe_id uuid references public.recipes (id) on delete set null,
  error text,
  cost_usd numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.leftovers (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default public.my_household_id() references public.households (id) on delete cascade,
  recipe_id uuid references public.recipes (id) on delete set null,
  label text not null,
  portions_left numeric not null default 0,
  cooked_on date not null,
  batch_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index leftovers_household_idx on public.leftovers (household_id, portions_left);

do $$
declare t text;
begin
  foreach t in array array['recipes','recipe_ratings','recipe_imports','leftovers'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  foreach t in array array['recipes','recipe_imports','leftovers'] loop
    execute format('create policy household_rows on public.%I for all to authenticated using (household_id = public.my_household_id() and public.is_allowed()) with check (household_id = public.my_household_id() and public.is_allowed())', t);
  end loop;
end $$;

create policy own_rows on public.recipe_ratings for all to authenticated
  using (user_id = auth.uid() and public.is_allowed())
  with check (user_id = auth.uid() and public.is_allowed());

-- Recipe photos: private bucket, one folder per household.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('recipes', 'recipes', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy recipes_select_household on storage.objects for select to authenticated
  using (bucket_id = 'recipes' and (storage.foldername(name))[1] = public.my_household_id()::text and public.is_allowed());
create policy recipes_insert_household on storage.objects for insert to authenticated
  with check (bucket_id = 'recipes' and (storage.foldername(name))[1] = public.my_household_id()::text and public.is_allowed());
create policy recipes_delete_household on storage.objects for delete to authenticated
  using (bucket_id = 'recipes' and (storage.foldername(name))[1] = public.my_household_id()::text and public.is_allowed());
