-- ersetzt durch bring_sync und bring_session.on_list (eingekauft_abgleichen)
drop function public.bring_bought(uuid[], uuid[]);
alter table public.bring_session drop column watching;
