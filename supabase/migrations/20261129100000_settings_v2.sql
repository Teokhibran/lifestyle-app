-- v2 (docs/03 "settings (new columns)"): display name, weight-loss cap for the game, look, partner visibility, sounds.
alter table public.settings
  add column if not exists display_name text,
  add column if not exists max_loss_kg_week numeric default 0.7,
  add column if not exists theme text not null default 'dark',
  add column if not exists show_game_to_partner boolean not null default true,
  add column if not exists game_sounds boolean not null default false;

alter table public.settings drop constraint if exists settings_theme_check;
alter table public.settings add constraint settings_theme_check check (theme in ('dark', 'system'));
