-- Several photos per Log message (e.g. a workout spread over 2-3 screenshots). image_path keeps the first
-- one, so older code and the 90-day cleanup keep working.
alter table public.messages add column if not exists image_paths text[];
