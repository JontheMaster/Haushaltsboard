-- Spotify: welche Rechte die Anmeldung einer Person hat (Abspielen braucht user-modify-playback-state).
-- Leer = alte Anmeldung vor dem 27.12.2026, die nur lesen darf; nach dem Neu-Verbinden steht hier die Liste von Spotify.
alter table public.spotify_accounts add column if not exists scopes text not null default '';
