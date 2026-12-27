-- Finanzen: Karte „Aufteilung“ (27.12.2026, Wunsch Jonathan): Nötiges / Schönes / Sparen vom gemeinsamen Geld, Schnitt der
-- letzten 3 vollen Monate (nach budget_month). Nur Haushalts-Buchungen, nur am Handy (Tablet bekommt null).
-- Sparen = Wertpapierkäufe (Verkäufe ziehen ab) und Umbuchungen mit „Sparen“ im Zweck; andere Umbuchungen stehen getrennt.
-- Welche Kategorie zu welcher Gruppe gehört, rechnet die App (modules.config.split von finanzen).
create or replace function public.fin_split()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  m0 date := date_trunc('month', now() at time zone 'Europe/Berlin')::date;
  first_m date;
  result jsonb;
begin
  if not (select private.is_member()) then
    raise exception 'Nur für Mitglieder';
  end if;
  if (select private.is_board()) then
    return null;
  end if;

  -- der allererste Monat fehlt meist halb und zählt nicht
  select min(budget_month) into first_m from public.fin_transactions where household;

  with months as (
    select distinct t.budget_month as m
      from public.fin_transactions t
     where t.household and t.budget_month >= (m0 - interval '3 months')::date and t.budget_month < m0 and t.budget_month > first_m
  ),
  tx as (
    select t.amount, t.category, c.kind,
           (coalesce(t.counterparty, '') ~* 'wertpapier(ver)?kauf' or coalesce(t.purpose, '') ~* '\mspar') as is_saving
      from public.fin_transactions t
      join public.fin_categories c on c.id = t.category
     where t.household and t.budget_month in (select m from months)
  ),
  n as (select greatest(1, count(*))::numeric as n from months)
  select jsonb_build_object(
    'months', coalesce((select jsonb_agg(m order by m) from months), '[]'::jsonb),
    'income', (select round(coalesce(sum(amount) filter (where kind = 'income' and amount > 0), 0) / (select n from n), 2) from tx),
    'saving', (select round(coalesce(-sum(amount) filter (where kind = 'transfer' and is_saving), 0) / (select n from n), 2) from tx),
    'other_transfers', (select round(coalesce(-sum(amount) filter (where kind = 'transfer' and not is_saving), 0) / (select n from n), 2) from tx),
    'categories', (select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'icon', c.icon, 'color', c.color,
                      'avg', (select round(coalesce(-sum(x.amount) filter (where x.amount < 0), 0) / (select n from n), 2) from tx x where x.category = c.id)) order by c.sort)
                     from public.fin_categories c where c.kind = 'expense')
  ) into result;
  return result;
end;
$$;
revoke all on function public.fin_split() from public, anon;
grant execute on function public.fin_split() to authenticated;
