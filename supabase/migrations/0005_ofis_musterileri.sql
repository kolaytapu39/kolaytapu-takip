begin;

create or replace function public.ofis_musterileri()
returns table (
  id uuid,
  ad_soyad text,
  aradigi text,
  islem_tipi text,
  butce_min numeric,
  butce_max numeric,
  bolge_tercihi text,
  oda_tercihi text,
  sicaklik text,
  durum text,
  danisman_id uuid,
  danisman_adi text,
  benim boolean,
  created_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.ad_soyad, m.aradigi, m.islem_tipi, m.butce_min, m.butce_max,
         m.bolge_tercihi, m.oda_tercihi, m.sicaklik, m.durum, m.danisman_id,
         p.ad_soyad, m.danisman_id = auth.uid(), m.created_at
  from public.musteriler m
  join public.profiles p on p.id = m.danisman_id
  where public.aktif_kullanici()
  order by m.created_at desc;
$$;

revoke all on function public.ofis_musterileri() from public, anon, authenticated;
grant execute on function public.ofis_musterileri() to authenticated;

commit;
