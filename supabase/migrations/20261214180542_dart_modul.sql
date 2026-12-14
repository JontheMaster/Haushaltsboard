-- Dart (Wunsch Jonathan 14.12.2026): PDC-Spielplan von TheSportsDB, abgelegt von der Edge Function `darts`.
create table public.darts_days (
  id text primary key,                 -- idEvent von TheSportsDB
  day date not null,                   -- Spieltag (Berlin)
  title text not null,                 -- z. B. „Paddy Power World Darts Championship Day 4“
  venue text,
  description text,                    -- erste Zeile der Beschreibung, z. B. „Round One x8“
  sessions jsonb not null default '[]', -- [{name afternoon|evening, start (UTC), matches [{n, home, away, home_score, away_score}]}]
  fetched_at timestamptz not null default now()
);
create index darts_days_day_idx on public.darts_days (day);

alter table public.darts_days enable row level security;
create policy "Mitglieder lesen" on public.darts_days for select to authenticated using ((select private.is_member()));

alter publication supabase_realtime add table public.darts_days;

insert into public.modules (id, enabled, config) values ('dart', true, '{}'::jsonb) on conflict (id) do nothing;

-- tagsüber alle 15 Minuten (10–00 Uhr Berlin im Winter)
select cron.schedule('darts-refresh', '*/15 9-23 * * *', $$
  select net.http_post(
    url := 'https://cdfjglisfkhbkrklkxek.supabase.co/functions/v1/darts',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from public.push_config where id = 1)),
    body := '{"action":"refresh"}'::jsonb,
    timeout_milliseconds := 60000
  );
$$);
