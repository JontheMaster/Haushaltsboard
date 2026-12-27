-- „Nicht vergessen“ (Wunsch Jonathan 27.12.2026): 1. was da oder offen ist und wann es weg muss (per NFC-Sticker gestartet),
-- 2. „Mal wieder“: Gewohnheiten wie Smoothie, die nach ein paar Tagen wieder auftauchen.

create table public.fresh_items (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(trim(label)) between 1 and 60),
  icon text not null default 'Apple',
  state text not null default 'da' check (state in ('da', 'offen')),
  started_on date not null,
  expires_on date not null,
  warn_on date not null,
  notified_at timestamptz,
  gone_at timestamptz,
  started_by uuid references public.members(id) on delete set null,
  action_id uuid references public.nfc_actions(id) on delete set null,
  created_at timestamptz not null default now()
);
-- pro Sache läuft höchstens eine Haltbarkeit
create unique index fresh_items_active on public.fresh_items (lower(label)) where gone_at is null;

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(trim(label)) between 1 and 60),
  icon text not null default 'CupSoda',
  every_days int not null default 3 check (every_days between 1 and 60),
  member uuid references public.members(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.habit_log (
  id uuid primary key default gen_random_uuid(),
  habit_id uuid not null references public.habits(id) on delete cascade,
  done_on date not null default (now() at time zone 'Europe/Berlin')::date,
  done_by uuid references public.members(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (habit_id, done_on)
);

alter table public.fresh_items enable row level security;
alter table public.habits enable row level security;
alter table public.habit_log enable row level security;
create policy "Mitglieder lesen" on public.fresh_items for select to authenticated using ((select private.is_member()));
create policy "Mitglieder ändern" on public.fresh_items for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));
create policy "Mitglieder alles" on public.habits for all to authenticated using ((select private.is_member())) with check ((select private.is_member()));
create policy "Mitglieder alles" on public.habit_log for all to authenticated using ((select private.is_member())) with check ((select private.is_member()));

alter publication supabase_realtime add table public.fresh_items, public.habits, public.habit_log;

alter table public.nfc_actions drop constraint nfc_actions_type_check;
alter table public.nfc_actions add constraint nfc_actions_type_check check (type = any (array['log','chore_done','todo_done','todo_create','bring_add','visit_toggle','notify','timer','night_mode','drive_home','briefing','fresh']));

-- Mitteilung „muss weg“ nur an Personen in config.push; Leviona schaltet sie selbst ein
insert into public.modules (id, enabled, config)
select 'nichtvergessen', true, jsonb_build_object('push', jsonb_agg(id)) from public.members where name = 'Jonathan'
on conflict (id) do nothing;

-- täglich 9 Uhr Berlin (Cron 7 und 8 Uhr UTC), Aufruf nur, wenn wirklich etwas weg muss
create or replace function private.fresh_reminders(p_force boolean default false)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare today date := (now() at time zone 'Europe/Berlin')::date;
begin
  if not p_force and extract(hour from now() at time zone 'Europe/Berlin') <> 9 then return; end if;
  if not exists (select 1 from public.modules where id = 'nichtvergessen' and enabled) then return; end if;
  if not exists (select 1 from public.fresh_items where gone_at is null and notified_at is null and warn_on <= today) then return; end if;
  perform net.http_post(
    url := 'https://cdfjglisfkhbkrklkxek.supabase.co/functions/v1/nfc',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select cron_key from public.push_config where id = 1)),
    body := '{"action":"fresh-due"}'::jsonb
  );
end;
$function$;
revoke all on function private.fresh_reminders(boolean) from public, anon, authenticated;
select cron.schedule('fresh-reminders', '0 7,8 * * *', 'select private.fresh_reminders()');
