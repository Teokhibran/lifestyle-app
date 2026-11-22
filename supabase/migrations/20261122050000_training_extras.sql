-- Phase 4: training details the program and Current numbers need.

-- Assisted machines (pull-up): the weight is the assist, so progress means less weight.
alter table public.exercises add column assisted boolean not null default false;

-- Which version of the lift a target is for (a substitution like "Shoulder press machine" in the
-- "Seated dumbbell shoulder press" slot), so numbers for different machines don't mix.
alter table public.exercise_targets add column exercise_name text;

-- The Log message a workout came from.
alter table public.workouts add column message_id uuid references public.messages (id) on delete set null;

create index if not exists exercises_user_session_idx on public.exercises (user_id, session_type, position);
create index if not exists exercise_targets_user_ex_idx on public.exercise_targets (user_id, exercise_id, as_of desc);
create index if not exists workouts_user_date_idx on public.workouts (user_id, date);
create index if not exists workout_sets_workout_idx on public.workout_sets (workout_id, set_no);
create index if not exists workout_sets_user_ex_idx on public.workout_sets (user_id, exercise_id);
