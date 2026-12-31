-- Handball- und Eishockey-WM mit den deutschen Spielen (Wunsch Jonathan 31.12.2026), Quelle „wm“ = Wikipedia + Sport1
alter table public.sport_games drop constraint sport_games_source_check;
alter table public.sport_games add constraint sport_games_source_check check (source in ('espn', 'proa', 'fiba', 'wm'));
alter table public.sport_games drop constraint sport_games_sport_check;
alter table public.sport_games add constraint sport_games_sport_check check (sport in ('football', 'basketball', 'handball', 'icehockey'));

-- beiden Teams folgen
update public.modules
set config = jsonb_set(config, '{follow}', coalesce(config -> 'follow', '[]'::jsonb) || '["hb-de", "eh-de"]'::jsonb)
where id = 'sport' and not coalesce(config -> 'follow', '[]'::jsonb) ?| array['hb-de', 'eh-de'];

select cron.schedule('sport-refresh', '7 */6 * * *', $$
  select net.http_post(
    url := 'https://cdfjglisfkhbkrklkxek.supabase.co/functions/v1/sport',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from public.push_config where id = 1)),
    body := jsonb_build_object('action', 'refresh', 'source', s),
    timeout_milliseconds := 90000
  )
  from unnest(array['espn', 'proa', 'fiba', 'wm']) s
  where exists (select 1 from public.modules where id = 'sport' and enabled);
$$);
