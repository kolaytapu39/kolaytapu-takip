begin;

create or replace function public.ofis_gosterimleri(
  p_bas timestamptz default null,
  p_bit timestamptz default null,
  p_portfoy uuid default null,
  p_musteri uuid default null
)
returns table (
  id uuid,
  tarih timestamptz,
  portfoy_id uuid,
  disaridan_adres text,
  musteri_id uuid,
  musteri_adi text,
  danisman_id uuid,
  danisman_adi text,
  ilgi smallint,
  musteri_yorumu text,
  sonuc text,
  teklif_tutari numeric,
  takip_tarihi date,
  notlar text,
  portfoy_no text,
  portfoy_baslik text,
  portfoy_mahalle text,
  portfoy_fiyat numeric,
  kapak_yolu text,
  benim boolean
)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.tarih, g.portfoy_id, g.disaridan_adres, g.musteri_id, m.ad_soyad,
         g.danisman_id, d.ad_soyad, g.ilgi, g.musteri_yorumu, g.sonuc, g.teklif_tutari,
         g.takip_tarihi, g.notlar, f.portfoy_no, f.baslik, f.mahalle, f.fiyat,
         s.kapak_yolu, g.danisman_id = auth.uid()
  from public.gosterimler g
  join public.musteriler m on m.id = g.musteri_id
  join public.profiles d on d.id = g.danisman_id
  left join public.portfoyler f on f.id = g.portfoy_id
  left join public.sahibinden_ilanlar s on s.id = f.sahibinden_ilan_id
  where public.aktif_kullanici()
    and (p_bas is null or g.tarih >= p_bas)
    and (p_bit is null or g.tarih < p_bit)
    and (p_portfoy is null or g.portfoy_id = p_portfoy)
    and (p_musteri is null or g.musteri_id = p_musteri)
  order by g.tarih desc, g.id
  limit 2000;
$$;

revoke all on function public.ofis_gosterimleri(timestamptz, timestamptz, uuid, uuid) from public, anon, authenticated;
grant execute on function public.ofis_gosterimleri(timestamptz, timestamptz, uuid, uuid) to authenticated;

commit;
