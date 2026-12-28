-- Neue YouTube-Videos am Fernseher (Wunsch Jonathan 28.12.2026): Kanäle, denen ihr folgt, und ihre neuesten Videos.
-- Schreiben und Videos nur über die Function `tv-videos`; die App liest die Kanäle und darf sie entfernen (nicht das Tablet).
create table public.tv_channels (
  channel_id text primary key check (channel_id ~ '^UC[A-Za-z0-9_-]{22}$'),
  name text not null,
  checked_at timestamptz,
  created_at timestamptz not null default now()
);
create table public.tv_videos (
  video_id text primary key check (video_id ~ '^[A-Za-z0-9_-]{11}$'),
  channel_id text not null references public.tv_channels on delete cascade,
  title text not null,
  published_at timestamptz not null,
  opened_at timestamptz
);
create index tv_videos_channel on public.tv_videos (channel_id, published_at desc);
alter table public.tv_channels enable row level security;
alter table public.tv_videos enable row level security;
create policy "Mitglieder lesen" on public.tv_channels for select to authenticated using ((select private.is_member()));
create policy "Mitglieder ohne Tablet entfernen" on public.tv_channels for delete to authenticated
  using ((select private.is_member()) and not (select private.is_board()));
insert into public.tv_channels (channel_id, name) values
  ('UCKGMHVipEvuZudhHD05FOYA', 'Simplicissimus'),
  ('UC9YTp5M6yYgSd6t0SeL2GQw', 'HandOfBlood');
