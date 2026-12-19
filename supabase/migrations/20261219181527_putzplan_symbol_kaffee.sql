-- Putzplan: Symbol Kaffeemaschine (Wunsch Jonathan 19.12.2026, neue Kaffeemaschine muss regelmäßig gereinigt werden)
alter table public.chore_rules drop constraint chore_rules_icon_check;
alter table public.chore_rules add constraint chore_rules_icon_check
  check (icon in ('Sparkles', 'Sprout', 'Droplets', 'Trash2', 'Shirt', 'Utensils', 'Coffee', 'Bath', 'WashingMachine', 'Recycle', 'PawPrint'));
-- falls schon eine Regel für die Kaffeemaschine angelegt ist, bekommt sie gleich das Symbol
update public.chore_rules set icon = 'Coffee' where title ~* '(kaffee|espresso|entkalk|siebträger)' and icon = 'Sparkles';
