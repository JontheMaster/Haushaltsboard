-- Netto-Buchung vom 19.11. kam erneut zum Zuordnen (27.12.2026): Die Kontoauszüge haben eine Lücke (bis 9.11., dann ab 26.11.).
-- Der nächtliche Job hielt den Tag für abgedeckt, weil es spätere Bankbuchungen gab. Jetzt zählt nur ein Auszug,
-- dessen Zeitraum den Tag wirklich enthält (und 3 Tage danach, so lange braucht die Bank).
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
       select 1 from public.fin_imports i
        where i."from" <= t.booked_on and i."to" >= t.booked_on + 3
          and (i.owner = t.owner
               or (t.household and exists (
                 select 1 from public.fin_profiles p where p.member = i.owner and i.account = any (p.joint_accounts))))
     );
  delete from public.fin_hints where created_at < now() - interval '1 day';
$function$;
