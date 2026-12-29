-- Vorwarnzeit beim Verlängern (Wunsch Jonathan 29.12.2026): Jeder Tipp auf + rechnete die Vorwarnzeit aus der vorigen, gerundeten
-- neu aus, aus 14 Tagen vorher wurden so 22. Jetzt zählt immer der Anfangswert: verlängern lässt sie gleich, verkürzen kürzt sie passend.
alter table public.fresh_items add column if not exists base_days int, add column if not exists base_warn int;
comment on column public.fresh_items.base_days is 'Tage vor der ersten Änderung im Fenster „Eingekauft“, null = noch nie geändert';
comment on column public.fresh_items.base_warn is 'Vorwarnzeit (Tage vorher) vor der ersten Änderung';

create or replace function public.bought_set_days(p_id uuid, p_days int, p_warn int default 1, p_icon text default 'Apple')
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  today date := (now() at time zone 'Europe/Berlin')::date;
  b public.bought_items;
  f public.fresh_items;
  days0 int;
  warn0 int;
  warn int;
begin
  if not private.is_member() then raise exception 'Nicht erlaubt'; end if;
  select * into b from public.bought_items where id = p_id for update;
  if not found then raise exception 'Nicht gefunden'; end if;
  select * into f from public.fresh_items where id = b.fresh_id and gone_at is null for update;
  if p_days is null then
    if f.id is not null then update public.fresh_items set gone_at = now() where id = f.id; end if;
    return;
  end if;
  if p_days < 1 or p_days > 365 then raise exception 'Tage 1 bis 365'; end if;
  if f.id is not null then
    days0 := greatest(1, coalesce(f.base_days, f.expires_on - f.started_on));
    warn0 := coalesce(f.base_warn, f.expires_on - f.warn_on);
    -- länger: Vorwarnzeit bleibt; kürzer: im gleichen Verhältnis (10 von 14 Tagen vorher wird bei 7 Tagen zu 5)
    warn := least(warn0, round(warn0::numeric * p_days / days0)::int);
    update public.fresh_items
    set expires_on = started_on + p_days, warn_on = started_on + p_days - warn, base_days = days0, base_warn = warn0,
        notified_at = case when started_on + p_days - warn > today then null else notified_at end
    where id = f.id;
    return;
  end if;
  warn := least(p_days, greatest(0, p_warn));
  update public.fresh_items set gone_at = now() where lower(label) = lower(left(trim(b.name), 60)) and gone_at is null;
  insert into public.fresh_items (label, icon, state, started_on, expires_on, warn_on, source)
  values (left(trim(b.name), 60), p_icon, 'da', today, today + p_days, today + p_days - warn, 'bring') returning * into f;
  update public.bought_items set fresh_id = f.id where id = b.id;
end;
$function$;

-- der laufende Joghurt: 21 Tage mit 14 Tagen Vorwarnung, haltbar bis 27.01. → Hinweis am 13.01.
update public.fresh_items set base_days = 21, base_warn = 14, warn_on = expires_on - 14
where id = 'a68af844-b8f8-4245-a1ca-8928a1803d66' and gone_at is null and expires_on = '2027-01-27';
