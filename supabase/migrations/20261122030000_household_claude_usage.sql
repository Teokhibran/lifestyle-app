-- Claude token totals for the whole household (both members), for the monthly spending cap.
-- Totals only, per model: members never see each other's messages.
create or replace function public.household_claude_usage(p_from date, p_to date)
returns table (model text, calls bigint, tokens_in bigint, tokens_out bigint, tokens_cache_read bigint, tokens_cache_write bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select m.model,
         count(*),
         coalesce(sum(m.tokens_in), 0),
         coalesce(sum(m.tokens_out), 0),
         coalesce(sum(m.tokens_cache_read), 0),
         coalesce(sum(m.tokens_cache_write), 0)
  from public.messages m
  where public.is_allowed()
    and m.role = 'assistant'
    and m.tokens_in is not null
    and m.date between p_from and p_to
    and m.user_id in (
      select hm.user_id from public.household_members hm where hm.household_id = public.my_household_id()
      union
      select auth.uid() where public.my_household_id() is null
    )
  group by m.model;
$$;

revoke all on function public.household_claude_usage(date, date) from public, anon;
grant execute on function public.household_claude_usage(date, date) to authenticated;
