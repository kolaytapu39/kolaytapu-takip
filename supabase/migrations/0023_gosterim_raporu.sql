-- Aralık [başlangıç, bitiş). Kaydı olmayan aktif profiller için gün null.
create function public.gosterim_raporu(p_bas timestamptz, p_bit timestamptz)
returns table(gun date, danisman_id uuid, danisman_adi text, ev_sayisi bigint, ziyaret_sayisi bigint)
language sql stable security definer set search_path = '' as $$
  select (g.tarih at time zone 'Europe/Istanbul')::date, p.id, p.ad_soyad,
         count(g.id), count(distinct (g.musteri_id, g.tarih)) filter (where g.id is not null)
  from public.profiles p
  left join public.gosterimler g on g.danisman_id = p.id and g.tarih >= p_bas and g.tarih < p_bit
  where public.aktif_kullanici() and (public.is_broker() or p.id = auth.uid())
    and (p.aktif or g.id is not null)
  group by 1, p.id, p.ad_soyad
$$;
revoke all on function public.gosterim_raporu(timestamptz,timestamptz) from public, anon;
grant execute on function public.gosterim_raporu(timestamptz,timestamptz) to authenticated;
