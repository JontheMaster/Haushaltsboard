-- Smoothie-Bibliothek (Wunsch Jonathan 28.12.2026): eigene kleine Sammlung im Reiter „Essen“, getrennt von den Kochrezepten.
-- Nur am Handy, nie am Tablet. Zutaten und Schritte als Textzeilen („250 ml Milch“). Bilder im privaten Bucket „recipes“.
create table public.smoothies (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  color text not null default 'beere' check (color in ('banane', 'mango', 'beere', 'gruen', 'heidelbeere')),
  ingredients text[] not null default '{}',
  steps text[] not null default '{}',
  tip text check (char_length(tip) <= 1000),
  image_path text,
  thumb_path text,
  created_by uuid references public.members (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.smoothies enable row level security;
create policy "Mitglieder ohne Tablet" on public.smoothies for all to authenticated
  using ((select private.is_member()) and not (select private.is_board()))
  with check ((select private.is_member()) and not (select private.is_board()));

alter publication supabase_realtime add table public.smoothies;

insert into public.modules (id, enabled, config) values ('smoothies', true, '{}'::jsonb) on conflict (id) do nothing;
