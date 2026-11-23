-- From Teo (Nov 22): weigh-in once a week (default Saturday, before the wrap); a daily "log your food"
-- reminder at 20:30 instead.
alter table public.settings alter column reminders set default
  '{"weigh_in": {"on": true, "day": "sat", "time": "07:30"}, "food_log": {"on": true, "time": "20:30"}, "start_week": {"on": true, "day": "sat", "time": "10:00"}, "cook": {"on": true, "time": "16:00"}}'::jsonb;

update public.settings
set reminders = jsonb_set(reminders, '{weigh_in,day}', '"sat"'::jsonb, true)
  || case when reminders ? 'food_log' then '{}'::jsonb else '{"food_log": {"on": true, "time": "20:30"}}'::jsonb end
where not (reminders->'weigh_in' ? 'day') or not (reminders ? 'food_log');
