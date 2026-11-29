-- Phase 10: recipe Claude calls are recorded as messages (mode 'recipe') so Usage and the $3 cap count them;
-- the Log screen only shows mode 'log'.
alter table public.messages drop constraint if exists messages_mode_check;
alter table public.messages add constraint messages_mode_check check (mode in ('log', 'stock_check', 'start_week', 'wrap', 'blueprint', 'recipe'));
