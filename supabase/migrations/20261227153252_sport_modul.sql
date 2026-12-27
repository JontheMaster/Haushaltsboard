-- Sport (Wunsch Jonathan 27.12.2026): Fußball und Basketball neben Dart. Spiele der gefolgten Teams, gefüllt von der Edge Function `sport`.
create table public.sport_games (
  id text primary key,                       -- 'espn:…' | 'proa:Tag:Heim-Gast' | 'fiba:…'
  source text not null check (source in ('espn', 'proa', 'fiba')),
  league text not null,
  sport text not null check (sport in ('football', 'basketball')),
  comp text not null,                        -- z. B. „Champions League“
  round text,
  start_at timestamptz not null,
  time_known boolean not null default true,
  follows text[] not null default '{}',      -- wem man folgen muss, um es zu sehen (FOLLOW_KEYS)
  home jsonb not null,                       -- {id, name, logo, flag}
  away jsonb not null,
  home_score int,
  away_score int,
  status text not null default 'pre' check (status in ('pre', 'in', 'post', 'off')),
  clock text,                                -- z. B. „67'“ oder „3. Viertel 1:49“
  details jsonb not null default '{}',       -- goals, top, shootout, url
  broadcasts text[] not null default '{}',   -- Anbieter (nie DAZN)
  tv_known boolean not null default false,   -- Sender schon bekannt (auch: keiner von unseren)
  stream_url text,
  watch_choice text,                         -- von Hand gewählter Anbieter, geht vor; 'none' = keiner
  ended_at timestamptz,
  updated_at timestamptz not null default now()
);
create index sport_games_start_idx on public.sport_games (start_at);
alter table public.sport_games enable row level security;
create policy "Mitglieder lesen" on public.sport_games for select to authenticated using ((select private.is_member()));
alter publication supabase_realtime add table public.sport_games;

/** Sender eines Spiels von Hand wählen (null = wieder automatisch) */
create or replace function public.sport_set_watch(p_id text, p_provider text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not private.is_member() then raise exception 'nicht erlaubt'; end if;
  update public.sport_games set watch_choice = left(p_provider, 30), updated_at = now() where id = p_id;
end;
$$;
revoke all on function public.sport_set_watch(text, text) from public, anon;
grant execute on function public.sport_set_watch(text, text) to authenticated;

insert into public.modules (id, enabled, config)
values ('sport', true, '{"follow": ["fb-de", "fb-bayern", "fb-cl-de", "bb-de", "bb-nuernberg", "bb-bayreuth"]}'::jsonb)
on conflict (id) do nothing;

-- Spielplan und Sender alle 6 Stunden
select cron.schedule('sport-refresh', '7 */6 * * *', $$
  select net.http_post(
    url := 'https://cdfjglisfkhbkrklkxek.supabase.co/functions/v1/sport',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from public.push_config where id = 1)),
    body := jsonb_build_object('action', 'refresh', 'source', s),
    timeout_milliseconds := 90000
  )
  from unnest(array['espn', 'proa', 'fiba']) s
  where exists (select 1 from public.modules where id = 'sport' and enabled);
$$);

-- jede Minute, aber nur solange ein Spiel läuft oder gleich beginnt
select cron.schedule('sport-live', '* * * * *', $$
  select net.http_post(
    url := 'https://cdfjglisfkhbkrklkxek.supabase.co/functions/v1/sport',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from public.push_config where id = 1)),
    body := '{"action":"live"}'::jsonb,
    timeout_milliseconds := 50000
  )
  where exists (select 1 from public.modules where id = 'sport' and enabled)
    and exists (
      select 1 from public.sport_games
      where status in ('pre', 'in') and time_known and start_at between now() - interval '5 hours' and now() + interval '1 minute'
    );
$$);
