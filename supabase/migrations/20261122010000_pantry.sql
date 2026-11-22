-- Food stock at home: groceries bought vs. home food used (each person's portion cost).
-- Stock left = pantry_start + groceries bought - home food used, all in the base currency.

alter table public.households
  add column pantry_start numeric;  -- value of food at home when tracking began; null = 0

-- Totals only, so members never see each other's food rows.
-- scope 'week' = p_from..p_to, scope 'to_date' = everything up to p_asof.
-- unknown = rows with no cost (left out of total).
create or replace function public.household_pantry(p_from date, p_to date, p_asof date)
returns table (kind text, scope text, currency text, total numeric, unknown bigint)
language sql
stable
security definer
set search_path = ''
as $$
  with members as (
    select m.user_id from public.household_members m
    where m.household_id = public.my_household_id()
    union
    select auth.uid() where public.my_household_id() is null
  ),
  rows as (
    select case when e.meal = 'grocery' then 'bought' else 'used' end as kind,
           e.date, e.currency, e.cost
    from public.entries e
    where public.is_allowed()
      and e.date <= greatest(p_to, p_asof)
      and (
        (e.meal = 'grocery' and (e.household_id = public.my_household_id()
            or (public.my_household_id() is null and e.user_id = auth.uid())))
        or (e.meal in ('breakfast', 'lunch', 'dinner', 'snack') and e.source = 'home'
            and e.user_id in (select user_id from members))
      )
  )
  select kind, 'week', currency, sum(cost), count(*) filter (where cost is null)
  from rows where date between p_from and p_to group by kind, currency
  union all
  select kind, 'to_date', currency, sum(cost), count(*) filter (where cost is null)
  from rows where date <= p_asof group by kind, currency;
$$;

revoke all on function public.household_pantry(date, date, date) from public, anon;
grant execute on function public.household_pantry(date, date, date) to authenticated;
