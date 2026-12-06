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
  order by g.tarih desc, g.id;
$$;

create index gosterim_tarih_id_idx on public.gosterimler (tarih desc, id);
create index musteri_aktif_takip_idx on public.musteriler (sonraki_takip, id)
  where durum = 'aktif' and sonraki_takip is not null;
create index kk_sunumlar_created_at_id_idx on public.kk_sunumlar (created_at, id);

alter table public.musteriler
  drop constraint musteriler_telefon_check,
  add constraint musteriler_telefon_check check (telefon ~ '^5[0-9]{9}$|^[+][1-9][0-9]{7,14}$');

alter table public.portfoyler
  drop constraint portfoyler_mal_sahibi_tel_check,
  add constraint portfoyler_mal_sahibi_tel_check check (mal_sahibi_tel ~ '^5[0-9]{9}$|^[+][1-9][0-9]{7,14}$');

alter table public.kk_arsalar
  drop constraint kk_arsalar_sahip_tel_check,
  add constraint kk_arsalar_sahip_tel_check check (sahip_tel ~ '^5[0-9]{9}$|^[+][1-9][0-9]{7,14}$');

alter table public.kk_muteahhitler
  drop constraint kk_muteahhitler_telefon_check,
  add constraint kk_muteahhitler_telefon_check check (telefon ~ '^5[0-9]{9}$|^[+][1-9][0-9]{7,14}$');

-- Aynı Türkiye cep numarasını iki farklı yazımla kaydetmeyi önle.
create unique index musteri_telefon_normalize_idx on public.musteriler
  ((case when telefon ~ '^[+]905[0-9]{9}$' then substr(telefon, 4) else telefon end));

create or replace function public.musteri_telefon_kontrol(tel text) returns text
language sql stable security definer set search_path = '' as $$
  with input as (
    select regexp_replace(tel, '[^0-9]', '', 'g') as digits, ltrim(tel) like '+%' as international
  ), normalized as (
    select case
      when digits ~ '^905[0-9]{9}$' then substr(digits, 3)
      when international then '+' || digits
      else regexp_replace(digits, '^0(?=5[0-9]{9}$)', '')
    end as phone from input
  )
  select p.ad_soyad
  from normalized n join public.musteriler m on m.telefon in (
    n.phone, case when n.phone ~ '^5[0-9]{9}$' then '+90' || n.phone end
  )
  join public.profiles p on p.id = m.danisman_id
  where public.aktif_kullanici() and m.danisman_id <> auth.uid()
  order by (m.telefon = n.phone) desc, m.id
  limit 1;
$$;

-- Danışmanlar yalnız mesaj hazırlamak için gereken etkin şablon alanlarını alır.
alter policy sablon_oku on public.whatsapp_sablonlari using (public.is_broker());

create function public.aktif_whatsapp_sablonlari()
returns table(id uuid, baslik text, metin text, sira integer, aktif boolean)
language sql stable security definer set search_path = '' as $$
  select s.id, s.baslik, s.metin, s.sira, s.aktif
  from public.whatsapp_sablonlari s where s.aktif and public.aktif_kullanici();
$$;

revoke all on function public.aktif_whatsapp_sablonlari() from public, anon, authenticated;
grant execute on function public.aktif_whatsapp_sablonlari() to authenticated;

create table public.hata_kayitlari (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kullanici_id uuid not null default auth.uid(),
  sayfa text not null check (char_length(sayfa) between 1 and 300),
  mesaj text not null check (char_length(mesaj) between 1 and 1000),
  ayrinti text check (char_length(ayrinti) <= 4000),
  surum text check (char_length(surum) <= 80),
  tarayici text check (char_length(tarayici) <= 500)
);
create index hata_kayitlari_created_at_id_idx on public.hata_kayitlari (created_at desc, id);
alter table public.hata_kayitlari enable row level security;
revoke all on public.hata_kayitlari from public, anon, authenticated;
grant insert (kullanici_id, sayfa, mesaj, ayrinti, surum, tarayici) on public.hata_kayitlari to authenticated;
grant select, delete on public.hata_kayitlari to authenticated;
create policy hata_ekle on public.hata_kayitlari for insert to authenticated
  with check ((select auth.uid()) = kullanici_id);
create policy hata_oku on public.hata_kayitlari for select to authenticated
  using ((select public.is_broker()));
create policy hata_sil on public.hata_kayitlari for delete to authenticated
  using ((select public.is_broker()));

commit;
