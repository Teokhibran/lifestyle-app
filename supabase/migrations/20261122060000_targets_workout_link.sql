-- Targets computed from a logged workout go away with that workout (deleting a wrong log undoes its numbers).
alter table public.exercise_targets
  add column workout_id uuid references public.workouts (id) on delete cascade;
