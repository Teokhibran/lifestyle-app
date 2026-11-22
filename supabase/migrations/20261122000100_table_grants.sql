-- New Supabase projects don't expose new tables to the API roles by default.
-- Grant table access to signed-in users; RLS policies still decide which rows they see.
grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on
  public.settings, public.foods, public.messages, public.entries,
  public.exercises, public.exercise_targets, public.workouts, public.workout_sets,
  public.blueprint_sections, public.plans, public.week_summaries
to authenticated;

-- Household: members read it and set the budget; membership changes only through ensure_household().
grant select, update on public.households to authenticated;
grant select on public.household_members to authenticated;

-- The allow list stays server-side only.
revoke all on public.app_allowed_emails from anon, authenticated;

grant all on all tables in schema public to service_role;
