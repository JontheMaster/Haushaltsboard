-- Dart: Nationalität pro Spieler (Wunsch Jonathan 15.12.2026), von TheSportsDB searchplayers, einmal geholt und gemerkt.
create table public.darts_players (
  name text primary key,
  nationality text,          -- wie bei TheSportsDB, z. B. „The Netherlands“
  flag text,                 -- Ländercode für flag-icons, z. B. 'nl', 'gb-eng'; null = unbekannt
  checked_at timestamptz not null default now()
);
alter table public.darts_players enable row level security;
create policy "Mitglieder lesen" on public.darts_players for select to authenticated using ((select private.is_member()));
alter publication supabase_realtime add table public.darts_players;
