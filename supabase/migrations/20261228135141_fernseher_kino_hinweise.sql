-- Fernseher und Board verbinden (Wunsch Jonathan 28.12.2026):
-- 1. tv_state.watch = was gerade am Fernseher läuft (Kinomodus, echte Endzeit), tv_state.supports = was der Launcher schon kann
-- 2. Hinweise am Fernseher (Befehl „notice“): Timer fertig, Losgehen, Heimweg. Die Datenbank legt sie selbst an.
-- 3. movies.logo_path = Schriftzug des Films für den Kino-Bildschirm

alter table public.tv_state add column if not exists watch jsonb, add column if not exists supports text[] not null default '{}';
alter table public.movies add column if not exists logo_path text, add column if not exists logo_checked_at timestamptz;
alter table public.drives add column if not exists tv_near_at timestamptz;

alter table public.tv_commands drop constraint tv_commands_type_check;
alter table public.tv_commands add constraint tv_commands_type_check
  check (type in ('playstation', 'power_on', 'watch_live', 'watch_title', 'notice'));
alter table public.tv_commands drop constraint tv_commands_source_check;
alter table public.tv_commands add constraint tv_commands_source_check check (source in ('app', 'alexa', 'board'));

-- Hinweis anlegen, wenn alles passt. Aufwecken nur bei Timern und nie nachts.
create or replace function private.tv_notice(p_kind text, p_title text, p_text text default null, p_icon text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  cfg jsonb;
  tv public.tv_state;
  s public.settings;
  berlin time := (now() at time zone 'Europe/Berlin')::time;
  night boolean;
  wake boolean;
begin
  select config into cfg from public.modules where id = 'fernseher' and enabled;
  if not found or not coalesce((cfg -> 'notices' ->> p_kind)::boolean, true) then return false; end if;
  select * into tv from public.tv_state where id = 1;
  if not found or not ('notice' = any (tv.supports)) then return false; end if;
  select * into s from public.settings where id = 1;
  -- bei Besuch nur Timer, keine Wege
  if s.visit_mode and p_kind <> 'timer' then return false; end if;
  night := coalesce(s.night_forced_until > now(), false)
    or coalesce(case when s.night_from <= s.night_to then berlin >= s.night_from and berlin < s.night_to
                     else berlin >= s.night_from or berlin < s.night_to end, false);
  wake := p_kind = 'timer' and coalesce((cfg ->> 'notice_wake')::boolean, true) and 'notice_wake' = any (tv.supports) and not night;
  if tv.screen = 'off' and not wake then return false; end if;
  insert into public.tv_commands (type, payload, source)
  values ('notice', jsonb_build_object('kind', p_kind, 'title', left(p_title, 80), 'text', left(p_text, 120), 'icon', p_icon,
                                       'seconds', 12, 'wake', wake, 'off_after_s', 180), 'board');
  return true;
exception when others then
  -- ein Hinweis darf nie den Timer, Weg oder Heimweg aufhalten
  raise warning 'tv_notice: %', sqlerrm;
  return false;
end;
$$;
revoke all on function private.tv_notice(text, text, text, text) from public, anon, authenticated;

-- Timer im Kochmodus laufen nur im Browser: das Gerät meldet sie hier als fertig
create or replace function public.tv_timer_done(p_label text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member() then raise exception 'nicht erlaubt'; end if;
  return private.tv_notice('timer', coalesce(nullif(trim(p_label), ''), 'Timer') || ' ist fertig', 'Timer beim Kochen', 'cook');
end;
$$;
revoke all on function public.tv_timer_done(text) from public, anon;
grant execute on function public.tv_timer_done(text) to authenticated;

-- Timer (Waschmaschine, Trockner …)
create or replace function private.tv_on_timer() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.ends_at > now() - interval '10 minutes' then
    perform private.tv_notice('timer', coalesce(nullif(new.done_text, ''), new.label || ' ist fertig'),
      'Fertig um ' || to_char(new.ends_at at time zone 'Europe/Berlin', 'HH24:MI'), 'timer');
  end if;
  return null;
end;
$$;
create trigger timers_tv_notice after update of finished_at on public.timers
  for each row when (old.finished_at is null and new.finished_at is not null and new.cancelled_at is null)
  execute function private.tv_on_timer();

-- Losgehen: nur wer die Mitteilung „Losgehen“ selbst eingeschaltet hat (transit legt die Zeile dann an)
create or replace function private.tv_on_leave() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  who text;
  trip jsonb;
  leg jsonb;
  leave_at timestamptz;
begin
  select name into who from public.members where id = new.member_id;
  select plan -> 'trip' into trip from public.transit_plans where member_id = new.member_id;
  leave_at := (trip ->> 'leaveAt')::timestamptz;
  if leave_at is null then return null; end if;
  select l into leg from jsonb_array_elements(trip -> 'legs') l where not coalesce((l ->> 'walk')::boolean, false) limit 1;
  perform private.tv_notice('leave',
    who || ' muss um ' || to_char(leave_at at time zone 'Europe/Berlin', 'HH24:MI') || ' los',
    concat_ws(' ab ', leg ->> 'line', leg ->> 'from'), 'leave');
  return null;
exception when others then
  raise warning 'tv_on_leave: %', sqlerrm;
  return null;
end;
$$;
create trigger transit_tv_notice after insert on public.transit_notified
  for each row when (new.kind = 'leave') execute function private.tv_on_leave();

-- Heimweg: einmal, wenn es noch höchstens 10 Minuten sind (nicht bei ganz kurzen Fahrten)
create or replace function private.tv_on_drive() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.tv_near_at is null and new.arrived_at is null and new.cancelled_at is null
     and new.eta between now() + interval '1 minute' and now() + interval '10 minutes'
     and new.started_at < now() - interval '3 minutes' then
    new.tv_near_at := now();
    perform private.tv_notice('drive',
      (select name from public.members where id = new.member) || ' ist in ' || ceil(extract(epoch from new.eta - now()) / 60)::int || ' Min da',
      'Ankunft ' || to_char(new.eta at time zone 'Europe/Berlin', 'HH24:MI'), 'drive');
  end if;
  return new;
end;
$$;
create trigger drives_tv_notice before update on public.drives for each row execute function private.tv_on_drive();
