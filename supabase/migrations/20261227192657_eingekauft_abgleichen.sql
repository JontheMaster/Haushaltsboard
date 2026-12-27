-- „Eingekauft“ (Wunsch Jonathan 27.12.2026): Karte oben mit allem, was in Bring! abgehakt wurde, und wo Tage laufen, zum Abgleichen.
create table public.bought_items (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  specification text not null default '',
  bought_at timestamptz not null default now(),
  -- laufende Haltbarkeit dazu
  fresh_id uuid references public.fresh_items(id) on delete set null,
  -- abgeglichen („Passt so“)
  seen_at timestamptz
);
create index bought_items_open on public.bought_items (bought_at) where seen_at is null;
create index bought_items_fresh on public.bought_items (fresh_id);
alter table public.bought_items enable row level security;
create policy "Mitglieder lesen" on public.bought_items for select to authenticated using ((select private.is_member()));
create policy "Mitglieder ändern" on public.bought_items for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));
alter publication supabase_realtime add table public.bought_items;

-- Namen auf der Einkaufsliste beim letzten Laden; null = noch nie verglichen
alter table public.bring_session add column on_list text[];

-- p_list = Liste, p_recent = „Zuletzt“: [{name, spec, tag}], tag = Tag „Ist da oder offen“ mit params.bring, sonst null
create or replace function public.bring_sync(p_list jsonb, p_recent jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
declare
  before text[];
  names text[] := array(select e ->> 'name' from jsonb_array_elements(p_list) e);
  today date := (now() at time zone 'Europe/Berlin')::date;
  b record;
  f record;
  tag record;
  fid uuid;
  title text;
  days int;
  warn int;
begin
  -- Sperre: Wand und Handy laden die Liste oft gleichzeitig, gezählt wird nur einmal
  select on_list into before from public.bring_session where id = 1 for update;
  if not found then return; end if;

  if before is not null then
    -- wieder auf der Liste kurz nach dem Abhaken = Rückgängig: der alte Stand gilt wieder
    for b in
      select i.id, i.fresh_id from public.bought_items i
      where i.seen_at is null and i.name = any (names) and not (i.name = any (before)) and i.bought_at > now() - interval '10 minutes'
    loop
      delete from public.bought_items where id = b.id;
      select x.id, x.label, x.created_at into f from public.fresh_items x
      where x.id = b.fresh_id and x.source = 'bring' and x.gone_at is null
        and not exists (select 1 from public.bought_items o where o.fresh_id = x.id);
      if found then
        delete from public.fresh_items where id = f.id;
        update public.fresh_items set gone_at = null where lower(label) = lower(f.label) and gone_at = f.created_at;
      end if;
    end loop;

    -- war auf der Liste, steht jetzt unter „Zuletzt“ = gekauft
    for b in
      select distinct on (e ->> 'name') e ->> 'name' as name, coalesce(e ->> 'spec', '') as spec, (e ->> 'tag')::uuid as tag
      from jsonb_array_elements(p_recent) e
      where e ->> 'name' = any (before) and not (e ->> 'name' = any (names))
    loop
      fid := null;
      select a.id, a.label, a.icon, a.params into tag from public.nfc_actions a
      where a.id = b.tag and a.type = 'fresh' and a.enabled and a.params @> '{"bring": true, "state": "da"}';
      if found then
        -- „Äpfel“ und „Rote Äpfel“ im selben Einkauf teilen sich eine Haltbarkeit
        select x.id into fid from public.fresh_items x
        where x.action_id = tag.id and x.source = 'bring' and x.gone_at is null and x.created_at > now() - interval '12 hours';
        if fid is null then
          title := left(coalesce(nullif(trim(tag.params ->> 'title'), ''), tag.label), 60);
          days := least(365, greatest(1, coalesce((tag.params ->> 'days')::numeric, 1)))::int;
          warn := least(days, greatest(0, coalesce((tag.params ->> 'warn_days')::numeric, 1)))::int;
          update public.fresh_items set gone_at = now() where lower(label) = lower(title) and gone_at is null;
          insert into public.fresh_items (label, icon, state, started_on, expires_on, warn_on, action_id, source)
          values (title, tag.icon, 'da', today, today + days, today + days - warn, tag.id, 'bring') returning id into fid;
        end if;
      end if;
      update public.bought_items set seen_at = now() where name = b.name and seen_at is null;
      insert into public.bought_items (name, specification, fresh_id) values (b.name, b.spec, fid);
    end loop;
  end if;

  update public.bring_session set on_list = names where id = 1 and on_list is distinct from names;
end;
$function$;
revoke all on function public.bring_sync(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.bring_sync(jsonb, jsonb) to service_role;

-- Beim Abgleichen: Tage ändern, für etwas anderes starten (p_warn = Tage vorher Bescheid) oder mit p_days null keine Tage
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
    -- Bescheid im gleichen Verhältnis: 10 von 14 Tagen vorher wird bei 7 Tagen zu 5
    warn := round((f.expires_on - f.warn_on)::numeric * p_days / greatest(1, f.expires_on - f.started_on));
    update public.fresh_items
    set expires_on = started_on + p_days, warn_on = started_on + p_days - warn,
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
revoke all on function public.bought_set_days(uuid, int, int, text) from public, anon;
grant execute on function public.bought_set_days(uuid, int, int, text) to authenticated;
