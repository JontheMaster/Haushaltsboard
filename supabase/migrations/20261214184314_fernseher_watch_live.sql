-- Darts „Jetzt schauen“ (Wunsch Jonathan 14.12.2026): Befehl watch_live mit payload {provider, channel, title}
alter table public.tv_commands add column payload jsonb;
alter table public.tv_commands drop constraint tv_commands_type_check;
alter table public.tv_commands add constraint tv_commands_type_check check (type in ('playstation', 'power_on', 'watch_live'));

drop function public.tv_request(text, text);
/** Befehl anlegen (App-Knopf und Alexa); liegt schon ein offener gleicher Befehl vor, wird keiner neu angelegt */
create or replace function public.tv_request(p_type text, p_source text default 'app', p_payload jsonb default null)
returns uuid
language plpgsql
security definer
set search_path to ''
as $$
declare
  existing uuid;
  created uuid;
begin
  if auth.role() <> 'service_role' and not private.is_member() then
    raise exception 'nicht erlaubt';
  end if;
  select id into existing from public.tv_commands
   where type = p_type and payload is not distinct from p_payload and delivered_at is null and expires_at > now()
   order by created_at limit 1;
  if existing is not null then return existing; end if;
  insert into public.tv_commands (type, payload, created_by, source)
  values (p_type, p_payload, case when auth.role() = 'service_role' then null else auth.uid() end, coalesce(p_source, 'app'))
  returning id into created;
  return created;
end;
$$;
revoke all on function public.tv_request(text, text, jsonb) from public, anon;
grant execute on function public.tv_request(text, text, jsonb) to authenticated, service_role;
