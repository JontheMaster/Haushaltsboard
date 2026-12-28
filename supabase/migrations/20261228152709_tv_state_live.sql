-- Symbol in der Ecke je nachdem, was am Fernseher läuft (Wunsch Jonathan 28.12.2026):
-- live = über das Board gestartete Live-Sendung {kind: dart|sport, title, app, since}, geschrieben von der Function `tv`
alter table public.tv_state add column if not exists live jsonb;
