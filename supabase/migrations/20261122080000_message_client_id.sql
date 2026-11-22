-- Offline queue (Phase 6): the phone gives each message an id, so a resend after a dropped
-- connection returns the first reply instead of logging the same food twice.
alter table public.messages add column client_id uuid;

create unique index messages_user_client_role_idx on public.messages (user_id, client_id, role)
  where client_id is not null;
