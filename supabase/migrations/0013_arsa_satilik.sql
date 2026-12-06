begin;

alter table public.kk_arsalar
  add column islem_turu text not null default 'kat_karsiligi' check (islem_turu in ('kat_karsiligi', 'satilik')),
  add column fiyat numeric check (fiyat >= 0 and fiyat < 'Infinity'::numeric),
  add column talep_metni text check (char_length(talep_metni) <= 500),
  add constraint kk_arsa_satilik_fiyat check (islem_turu <> 'satilik' or fiyat is not null);

create function public.arsa_eski_talep_metni(oran numeric, talepler text) returns text
language sql immutable set search_path = '' as $$
  select nullif(rtrim(left(concat_ws(E'\n',
    '%' || trim_scale(oran)::text, nullif(btrim(talepler), '')), 500)), '');
$$;
revoke all on function public.arsa_eski_talep_metni(numeric, text) from public, anon, authenticated;

-- Keep the original columns intact, including any text beyond the new limit.
update public.kk_arsalar
set talep_metni = public.arsa_eski_talep_metni(sahibe_oran, talepler);

drop function public.kk_arsalar_ofis();
create function public.kk_arsalar_ofis()
returns table (
  id uuid,
  mahalle text,
  ada text,
  parsel text,
  arsa_m2 numeric,
  imar_durumu text,
  kat_adedi integer,
  emsal numeric,
  taks numeric,
  taban_oturumu_m2 numeric,
  normal_kat_m2 numeric,
  toplam_insaat_m2 numeric,
  sahibe_oran numeric,
  islem_turu text,
  fiyat numeric,
  talep_metni text,
  talepler text,
  sahip_ad text,
  kaynak text,
  durum text,
  danisman_id uuid,
  created_at timestamptz,
  updated_at timestamptz,
  created_by uuid,
  danisman_adi text,
  benim boolean
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.mahalle, r.ada, r.parsel, r.arsa_m2,
         r.imar_durumu, r.kat_adedi, r.emsal, r.taks, r.taban_oturumu_m2,
         r.normal_kat_m2, r.toplam_insaat_m2, r.sahibe_oran, r.islem_turu, r.fiyat, r.talep_metni, r.talepler, r.sahip_ad,
         r.kaynak, r.durum, r.danisman_id, r.created_at, r.updated_at,
         r.created_by, p.ad_soyad, r.danisman_id = auth.uid()
  from public.kk_arsalar r
  join public.profiles p on p.id = r.danisman_id
  where public.aktif_kullanici()
  order by r.created_at desc, r.id;
$$;

revoke all on function public.kk_arsalar_ofis() from public, anon, authenticated;
grant execute on function public.kk_arsalar_ofis() to authenticated;

drop function public.kk_sunumlar_ofis(uuid, uuid);
create function public.kk_sunumlar_ofis(p_arsa uuid default null, p_muteahhit uuid default null)
returns table (
  id uuid,
  arsa_id uuid,
  muteahhit_id uuid,
  tarih date,
  sonuc text,
  teklif_oran numeric,
  danisman_id uuid,
  notlar text,
  created_at timestamptz,
  updated_at timestamptz,
  created_by uuid,
  mahalle text,
  ada text,
  parsel text,
  islem_turu text,
  fiyat numeric,
  talep_metni text,
  muteahhit_adi text,
  firma text,
  danisman_adi text
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.arsa_id, r.muteahhit_id, r.tarih, r.sonuc,
         r.teklif_oran, r.danisman_id, r.notlar, r.created_at, r.updated_at,
         r.created_by, a.mahalle, a.ada, a.parsel, a.islem_turu, a.fiyat, a.talep_metni, m.ad_soyad,
         m.firma, p.ad_soyad
  from public.kk_sunumlar r
  join public.profiles p on p.id = r.danisman_id
  join public.kk_arsalar a on a.id = r.arsa_id
  join public.kk_muteahhitler m on m.id = r.muteahhit_id
  where public.aktif_kullanici()
    and (p_arsa is null or r.arsa_id = p_arsa)
    and (p_muteahhit is null or r.muteahhit_id = p_muteahhit)
  order by r.tarih desc, r.created_at desc, r.id;
$$;

revoke all on function public.kk_sunumlar_ofis(uuid, uuid) from public, anon, authenticated;
grant execute on function public.kk_sunumlar_ofis(uuid, uuid) to authenticated;

commit;
