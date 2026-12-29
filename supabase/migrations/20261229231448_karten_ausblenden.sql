-- Karten oben lange drücken (Wunsch Jonathan 30.12.2026)
-- „Noch da“ / „Muss weg“: einen Tag ausblenden
alter table public.fresh_items add column if not exists snoozed_at timestamptz;

-- Öffi-Verbindung für genau einen Termin ausblenden (z. B. weil man Auto fährt): keine Karte, keine Mitteilung
create table public.transit_skips (
  member_id uuid not null references public.members(id) on delete cascade,
  trip_key text not null,
  title text not null,
  starts_at timestamptz not null,
  created_at timestamptz not null default now(),
  primary key (member_id, trip_key)
);
alter table public.transit_skips enable row level security;
create policy "Nur Mitglieder" on public.transit_skips for all to authenticated using ((select private.is_member())) with check ((select private.is_member()));
revoke all on public.transit_skips from anon;
