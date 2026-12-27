-- „Nicht vergessen“: Haltbarkeit startet beim Abhaken in Bring! (Wunsch Jonathan 27.12.2026).
-- watching = Tags („Ist da oder offen“ mit params.bring), deren Lebensmittel zuletzt auf der Einkaufsliste stand.
alter table public.bring_session add column watching uuid[] not null default '{}';
alter table public.fresh_items add column source text not null default 'nfc' check (source in ('nfc', 'bring'));

-- p_on: steht gerade auf der Liste; p_recent: steht unter „Zuletzt“ (und nicht mehr auf der Liste)
create or replace function public.bring_bought(p_on uuid[], p_recent uuid[])
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  before uuid[];
  today date := (now() at time zone 'Europe/Berlin')::date;
  tag record;
  item record;
  title text;
  days int;
  warn int;
begin
  -- Sperre: Wand und Handy laden die Liste oft gleichzeitig, gestartet wird nur einmal
  select watching into before from public.bring_session where id = 1 for update;
  if not found then return; end if;

  -- wieder auf der Liste kurz nach dem Abhaken = Rückgängig: der alte Stand gilt wieder
  for item in
    select f.id, f.label, f.created_at from public.fresh_items f
    where f.source = 'bring' and f.gone_at is null and f.action_id = any (p_on) and not (f.action_id = any (before))
      and f.created_at > now() - interval '10 minutes'
  loop
    delete from public.fresh_items where id = item.id;
    update public.fresh_items set gone_at = null where lower(label) = lower(item.label) and gone_at = item.created_at;
  end loop;

  -- war auf der Liste, steht jetzt unter „Zuletzt“ = gekauft
  for tag in
    select a.id, a.label, a.icon, a.params from public.nfc_actions a
    where a.id = any (before) and a.id = any (p_recent) and not (a.id = any (p_on))
      and a.type = 'fresh' and a.enabled and a.params @> '{"bring": true, "state": "da"}'
  loop
    title := left(coalesce(nullif(trim(tag.params ->> 'title'), ''), tag.label), 60);
    days := least(365, greatest(1, coalesce((tag.params ->> 'days')::numeric, 1)))::int;
    warn := least(days, greatest(0, coalesce((tag.params ->> 'warn_days')::numeric, 1)))::int;
    update public.fresh_items set gone_at = now() where lower(label) = lower(title) and gone_at is null;
    insert into public.fresh_items (label, icon, state, started_on, expires_on, warn_on, action_id, source)
    values (title, tag.icon, 'da', today, today + days, today + days - warn, tag.id, 'bring');
  end loop;

  update public.bring_session set watching = p_on where id = 1 and watching is distinct from p_on;
end;
$function$;
revoke all on function public.bring_bought(uuid[], uuid[]) from public, anon, authenticated;
grant execute on function public.bring_bought(uuid[], uuid[]) to service_role;

-- die vorhandenen Obst-Tags starten ab jetzt beim Abhaken
update public.nfc_actions set params = params || '{"bring": true}' where type = 'fresh' and params ->> 'state' = 'da';
