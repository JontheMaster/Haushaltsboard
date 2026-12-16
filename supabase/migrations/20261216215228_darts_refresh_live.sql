-- Dart (16.12.2026): während einer laufenden Session alle 5 Min holen, sonst wie bisher alle 15 Min.
-- Die Prüfung läuft in SQL, damit außerhalb der Sessions keine zusätzlichen Function-Aufrufe entstehen.
select cron.unschedule('darts-refresh');
select cron.schedule('darts-refresh', '*/5 9-23 * * *', $$
  select net.http_post(
    url := 'https://cdfjglisfkhbkrklkxek.supabase.co/functions/v1/darts',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from public.push_config where id = 1)),
    body := '{"action":"refresh"}'::jsonb,
    timeout_milliseconds := 60000
  )
  where extract(minute from now())::int % 15 < 5
     or exists (
       select 1
       from public.darts_days d, jsonb_array_elements(d.sessions) s
       where d.day = (now() at time zone 'Europe/Berlin')::date
         and (s->>'start')::timestamptz between now() - interval '6 hours' and now() + interval '5 minutes'
         and exists (select 1 from jsonb_array_elements(s->'matches') m where m->>'home_score' is null)
     );
$$);
