-- Ordnet ein Mensch eine offene Apple-/Google-Pay-Buchung zu (egal über welchen Weg in der App), gilt sie als bestätigt.
-- Bisher tat das nur fin_review_assign, nicht der Reiter Finanzen am Handy; der nächtliche Job hätte dort noch einmal gefragt.
create or replace function private.fin_wallet_confirm()
returns trigger
language plpgsql
set search_path to ''
as $function$
begin
  if new.source in ('applepay', 'googlepay') and new.status = 'pending' and not new.needs_review
     and (select auth.uid()) is not null then
    new.review_reason := 'bestätigt';
  end if;
  return new;
end;
$function$;

drop trigger if exists fin_wallet_confirm on public.fin_transactions;
create trigger fin_wallet_confirm before update of category, needs_review
  on public.fin_transactions for each row execute function private.fin_wallet_confirm();
