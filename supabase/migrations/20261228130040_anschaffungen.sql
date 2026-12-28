-- Anschaffungsliste (Wunsch Jonathan 28.12.2026): was wir uns irgendwann kaufen wollen, getrennt von Bring!.
-- Gemeinsam für beide, nur am Handy, nie am Tablet.
create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  price numeric(10, 2) check (price >= 0),
  url text check (url ~* '^https?://' and char_length(url) <= 2000),
  note text check (char_length(note) <= 500),
  priority text not null default 'irgendwann' check (priority in ('bald', 'irgendwann', 'idee')),
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now(),
  bought_at timestamptz,
  bought_by uuid references public.members (id) on delete set null
);

alter table public.purchases enable row level security;
create policy "Mitglieder ohne Tablet" on public.purchases for all to authenticated
  using ((select private.is_member()) and not (select private.is_board()))
  with check ((select private.is_member()) and not (select private.is_board()));

alter publication supabase_realtime add table public.purchases;

insert into public.modules (id, enabled, config) values ('anschaffungen', true, '{}'::jsonb) on conflict (id) do nothing;
