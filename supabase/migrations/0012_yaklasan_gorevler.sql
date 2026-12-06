begin;

create function public.gorevler_bugun_yarin(bugun date, danisman uuid default null)
returns setof public.gorevler
language sql stable security invoker set search_path = '' as $$
  -- Her günün ilk 50 satırı ve sonraki sayfayı belirleyen bir ek satır.
  (select g.* from public.gorevler g
   where g.tarih = bugun and (danisman is null or g.danisman_id = danisman)
   order by g.saat nulls last, g.id limit 51)
  union all
  (select g.* from public.gorevler g
   where g.tarih = bugun + 1 and not g.tamamlandi
     and (danisman is null or g.danisman_id = danisman)
   order by g.saat nulls last, g.id limit 51);
$$;

create function public.acik_gorev_sayilari(bugun date)
returns table (vadesi_gelen integer, yarin integer)
language sql stable security invoker set search_path = '' as $$
  select count(*) filter (where g.tarih <= bugun)::integer,
         count(*) filter (where g.tarih = bugun + 1)::integer
  from public.gorevler g
  where g.danisman_id = auth.uid() and not g.tamamlandi and g.tarih <= bugun + 1;
$$;

revoke all on function public.gorevler_bugun_yarin(date, uuid), public.acik_gorev_sayilari(date)
  from public, anon, authenticated;
grant execute on function public.gorevler_bugun_yarin(date, uuid), public.acik_gorev_sayilari(date)
  to authenticated;

commit;
