-- Look B (docs/06, Phase 7b): new default theme `bright`. Both people only had the default 'dark', so move them over.
alter table public.settings drop constraint if exists settings_theme_check;
alter table public.settings alter column theme set default 'bright';
update public.settings set theme = 'bright' where theme = 'dark';
alter table public.settings add constraint settings_theme_check check (theme in ('bright', 'dark', 'system'));
