-- Fernseher / PlayStation-Modus (Wunsch Jonathan 14.12.2026, docs/fernseher-steuerung.md).
-- Board legt Befehle ab, der Fernseh-Launcher holt sie per Long-Polling über die Edge Function `tv` und meldet zurück.
create table public.tv_commands (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('playstation', 'power_on')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '60 seconds',
  delivered_at timestamptz,
  acked_at timestamptz,
  ok boolean,
  error text,
  state jsonb,
  created_by uuid references public.members (id) on delete set null,
  source text not null default 'app' check (source in ('app', 'alexa'))
);
create index tv_commands_open_idx on public.tv_commands (created_at) where delivered_at is null;

-- aktueller Stand des Fernsehers (eine Zeile)
create table public.tv_state (
  id int primary key default 1 check (id = 1),
  playstation text,                 -- 'on' | 'off'
  screen text,                      -- 'on' | 'off'
  foreground text,                  -- z. B. 'input:hdmi4' oder App-Paket
  playstation_since timestamptz,    -- seit wann die PS4 an ist
  updated_at timestamptz not null default now()
);
insert into public.tv_state (id) values (1) on conflict do nothing;

alter table public.tv_commands enable row level security;
alter table public.tv_state enable row level security;
create policy "Mitglieder lesen" on public.tv_commands for select to authenticated using ((select private.is_member()));
create policy "Mitglieder lesen" on public.tv_state for select to authenticated using ((select private.is_member()));
alter publication supabase_realtime add table public.tv_state;
alter publication supabase_realtime add table public.tv_commands;

/** Befehl anlegen (App-Knopf und Alexa); liegt schon ein offener gleichen Typs vor, wird keiner neu angelegt */
create or replace function public.tv_request(p_type text, p_source text default 'app')
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  existing uuid;
  created uuid;
begin
  if auth.role() <> 'service_role' and not private.is_member() then
    raise exception 'nicht erlaubt';
  end if;
  select id into existing from public.tv_commands
   where type = p_type and delivered_at is null and expires_at > now()
   order by created_at limit 1;
  if existing is not null then return existing; end if;
  insert into public.tv_commands (type, created_by, source)
  values (p_type, case when auth.role() = 'service_role' then null else auth.uid() end, coalesce(p_source, 'app'))
  returning id into created;
  return created;
end;
$$;
revoke all on function public.tv_request(text, text) from public, anon;
grant execute on function public.tv_request(text, text) to authenticated, service_role;

/** Nächsten offenen Befehl genau einmal ausliefern (nur die Edge Function) */
create or replace function public.tv_claim_command()
returns setof public.tv_commands
language sql
security definer
set search_path to ''
as $$
  update public.tv_commands c set delivered_at = now()
   where c.id = (select id from public.tv_commands
                  where delivered_at is null and expires_at > now()
                  order by created_at limit 1
                  for update skip locked)
  returning c.*;
$$;
revoke all on function public.tv_claim_command() from public, anon, authenticated;
grant execute on function public.tv_claim_command() to service_role;

insert into public.modules (id, enabled, config) values ('fernseher', true, '{}'::jsonb) on conflict (id) do nothing;

-- alte Befehle nach 30 Tagen weg (läuft im täglichen Aufräumen mit)
select cron.schedule('tv-commands-cleanup', '20 3 * * *', $$ delete from public.tv_commands where created_at < now() - interval '30 days' $$);
