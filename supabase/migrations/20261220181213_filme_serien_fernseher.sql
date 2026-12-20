-- Filme: Film/Serie am Fernseher öffnen, „Unsere Serie“ (Wunsch Jonathan 20.12.2026)
alter table public.tv_commands drop constraint tv_commands_type_check;
alter table public.tv_commands add constraint tv_commands_type_check check (type in ('playstation', 'power_on', 'watch_live', 'watch_title'));

-- genau eine Serie „schauen wir gerade“
alter table public.movies add column watching_since timestamptz;
create unique index movies_one_watching on public.movies ((true)) where watching_since is not null;
-- Staffel-Stand von TMDB (letzte/nächste Folge), für „Neue Staffel“
alter table public.movies add column tv_info jsonb;

alter table public.movie_suggestions drop constraint movie_suggestions_section_check;
alter table public.movie_suggestions add constraint movie_suggestions_section_check check (section in ('neu', 'passt', 'serie'));

create or replace function public.movie_set_watching(p_id uuid)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if auth.role() <> 'service_role' and not private.is_member() then
    raise exception 'nicht erlaubt';
  end if;
  update public.movies set watching_since = null where watching_since is not null and (p_id is null or id <> p_id);
  if p_id is not null then
    update public.movies set watching_since = coalesce(watching_since, now()), status = 'merkliste' where id = p_id and kind = 'tv';
  end if;
end;
$$;
revoke all on function public.movie_set_watching(uuid) from public, anon;
grant execute on function public.movie_set_watching(uuid) to authenticated, service_role;
