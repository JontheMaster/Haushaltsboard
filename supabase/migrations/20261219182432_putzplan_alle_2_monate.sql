-- Putzplan: Rhythmus „Alle 2 Monate“ (Wunsch Jonathan 19.12.2026): wie monatlich, aber nur jeden zweiten Monat ab anchor_date
alter table public.chore_rules drop constraint chore_rules_rhythm_check;
alter table public.chore_rules add constraint chore_rules_rhythm_check
  check (rhythm in ('daily', 'weekly', 'biweekly', 'monthly', 'bimonthly', 'weekdays'));

create or replace function private.generate_chores(p_rule uuid default null::uuid)
 returns void
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  today date := (now() at time zone 'Europe/Berlin')::date;
  monday date := date_trunc('week', (now() at time zone 'Europe/Berlin')::date)::date;
  people uuid[];
  r record;
  d date;
  hit boolean;
  idx int;
  per_week boolean;
  months int;
begin
  -- Jonathan zuerst (person-a), dann Leviona (person-b): Reihenfolge fürs Abwechseln
  select array_agg(id order by color) into people from public.members where not is_board;

  for r in
    select * from public.chore_rules where active and (p_rule is null or id = p_rule)
  loop
    -- „irgendwann in der Woche“ gibt es nur bei wöchentlich, alle 2 Wochen, monatlich und alle 2 Monate
    per_week := r.placement = 'week' and r.rhythm in ('weekly', 'biweekly', 'monthly', 'bimonthly');

    for d in
      select g::date from generate_series(case when per_week then monday else today end, today + 13, interval '1 day') g
    loop
      continue when d < r.anchor_date;
      -- Monate seit dem Start (für monatlich und alle 2 Monate)
      months := (extract(year from d) * 12 + extract(month from d))::int
              - (extract(year from r.anchor_date) * 12 + extract(month from r.anchor_date))::int;
      hit := case r.rhythm
        when 'daily' then true
        when 'weekly' then extract(isodow from d) = extract(isodow from r.anchor_date)
        when 'biweekly' then extract(isodow from d) = extract(isodow from r.anchor_date) and ((d - r.anchor_date) / 7) % 2 = 0
        when 'monthly' then extract(day from d) = least(
          extract(day from r.anchor_date),
          extract(day from (date_trunc('month', d) + interval '1 month - 1 day')))
        when 'bimonthly' then months % 2 = 0 and extract(day from d) = least(
          extract(day from r.anchor_date),
          extract(day from (date_trunc('month', d) + interval '1 month - 1 day')))
        when 'weekdays' then extract(isodow from d)::smallint = any (r.weekdays)
        else false
      end;
      continue when not hit;

      idx := case r.rhythm
        when 'daily' then d - r.anchor_date
        when 'biweekly' then (d - r.anchor_date) / 14
        when 'monthly' then months
        when 'bimonthly' then months / 2
        else (date_trunc('week', d)::date - date_trunc('week', r.anchor_date)::date) / 7
      end;

      insert into public.chore_tasks (rule_id, occurs_on, due_date, week_start, assignee)
      values (
        r.id,
        d,
        case when per_week then null else d end,
        date_trunc('week', d)::date,
        case r.assignee_mode
          when 'fixed' then r.assignee
          when 'alternate' then people[1 + (idx % greatest(array_length(people, 1), 1))]
          else null
        end
      )
      on conflict (rule_id, occurs_on) do nothing;
    end loop;
  end loop;
end;
$function$;
