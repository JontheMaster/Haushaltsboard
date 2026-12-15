-- Fix (15.12.2026, Jonathan): eine Apple-Pay-Buchung kam nach dem Zuordnen jede Nacht wieder.
-- 1. „Nicht in der Bankbuchung gefunden“ nur, wenn ein Kontoauszug den Tag schon abdeckt (CSV-Buchung mind. 3 Tage später).
-- 2. Zuordnen einer offenen Apple/Google-Pay-Buchung gilt als bestätigt (review_reason 'bestätigt'), der Job fragt nicht erneut.
create or replace function private.fin_daily_cleanup()
returns void
language sql
security definer
set search_path to ''
as $function$
  update public.fin_transactions t
     set needs_review = true, review_reason = 'Nicht in der Bankbuchung gefunden'
   where t.source in ('applepay', 'googlepay') and t.status = 'pending' and t.review_reason is null
     and t.booked_on < (now() at time zone 'Europe/Berlin')::date - 14
     and exists (
       select 1 from public.fin_transactions x
        where x.source not in ('applepay', 'googlepay')
          and (x.owner = t.owner or (t.household and x.household))
          and x.booked_on >= t.booked_on + 3
     );
  delete from public.fin_hints where created_at < now() - interval '1 day';
$function$;

create or replace function public.fin_review_assign(p_id uuid, p_category text, p_always boolean default false)
returns integer
language plpgsql
security definer
set search_path to ''
as $function$
declare
  viewer uuid := (select auth.uid());
  board boolean := (select private.is_board());
  t public.fin_transactions;
  more int := 0;
begin
  if not (select private.is_member()) then
    raise exception 'Nur für Mitglieder';
  end if;
  select * into t from public.fin_transactions x where x.id = p_id and (x.household or (not board and x.owner = viewer));
  if t.id is null then
    raise exception 'Buchung nicht gefunden';
  end if;
  if not exists (select 1 from public.fin_categories c where c.id = p_category) then
    raise exception 'Kategorie unbekannt';
  end if;
  -- offene Wallet-Buchung: zugeordnet = bestätigt, sonst holt sie der nächtliche Job wieder hoch
  update public.fin_transactions
     set category = p_category, needs_review = false,
         review_reason = case when source in ('applepay', 'googlepay') and status = 'pending' then 'bestätigt' else null end
   where id = t.id;
  if p_always and length(trim(t.counterparty)) >= 2 then
    delete from public.fin_rules r where r.owner = t.owner and r.field = 'counterparty' and r.created_from = 'manual' and r.pattern = left(trim(t.counterparty), 120);
    insert into public.fin_rules (pattern, field, category, household, owner, created_from)
      values (left(trim(t.counterparty), 120), 'counterparty', p_category, t.household, t.owner, 'manual');
    update public.fin_transactions x set category = p_category, needs_review = false,
           review_reason = case when x.source in ('applepay', 'googlepay') and x.status = 'pending' then 'bestätigt' else null end
     where x.owner = t.owner and x.needs_review and x.counterparty = t.counterparty and x.id <> t.id
       and (x.household or (not board and x.owner = viewer));
    get diagnostics more = row_count;
  end if;
  return more;
end;
$function$;

-- die Netto-Buchung vom 19.11. (und alle gleichen Fälle): Kontoauszug deckt den Tag noch nicht ab → nicht mehr fragen, Abgleich beim nächsten Import
update public.fin_transactions t
   set needs_review = false, review_reason = null
 where t.source in ('applepay', 'googlepay') and t.status = 'pending' and t.review_reason = 'Nicht in der Bankbuchung gefunden'
   and not exists (
     select 1 from public.fin_transactions x
      where x.source not in ('applepay', 'googlepay')
        and (x.owner = t.owner or (t.household and x.household))
        and x.booked_on >= t.booked_on + 3
   );
