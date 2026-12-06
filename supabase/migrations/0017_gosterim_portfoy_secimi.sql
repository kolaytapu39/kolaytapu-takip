begin;

create function public.gosterim_portfoyleri(p_danisman uuid, p_arama text, p_satilanlar boolean)
returns table (
  id uuid, portfoy_no text, baslik text, fiyat numeric, sorumlu_id uuid, durum text,
  created_at timestamptz, kapak_yolu text, ilan_danisman_adi text, tamamlandi boolean, fiyatsiz boolean
)
language sql stable security invoker set search_path = '' as $$
  select p.id, p.portfoy_no, p.baslik, p.fiyat, p.sorumlu_id, p.durum,
    p.created_at, i.kapak_yolu, i.danisman_adi, p.durum <> 'aktif', p.fiyat is null
  from public.portfoyler p
  left join public.sahibinden_ilanlar i on i.id = p.sahibinden_ilan_id
  where (p.durum = 'aktif' or (p_satilanlar and p.durum in ('satildi', 'kiralandi')))
    and (p_danisman is null or p.sorumlu_id = p_danisman)
    and (p_arama = '' or exists (
      select 1 from (values (p.baslik), (p.mahalle), (p.portfoy_no)) as alan(deger)
      where strpos(lower(translate(alan.deger, 'ÇĞİIÖŞÜÂÎÛçğıöşüâîû', 'CGIIOSUAIUcgiosuaiu')), p_arama) > 0
    ));
$$;
revoke all on function public.gosterim_portfoyleri(uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.gosterim_portfoyleri(uuid, text, boolean) to authenticated;

commit;
