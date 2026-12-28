-- Smoothies auch an der Wand (Wunsch Jonathan 28.12.2026): das Tablet darf lesen, ändern weiter nur am Handy.
create policy "Mitglieder lesen" on public.smoothies for select to authenticated using ((select private.is_member()));
