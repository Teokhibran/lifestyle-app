-- Phase 2: token usage per Claude reply, and fast lookups for the Log screen and the rate limit.
alter table public.messages
  add column model text,
  add column tokens_cache_read int,
  add column tokens_cache_write int;

create index if not exists messages_user_date_idx on public.messages (user_id, date, created_at);
create index if not exists messages_user_created_idx on public.messages (user_id, created_at);
create index if not exists entries_user_item_idx on public.entries (user_id, lower(item));
