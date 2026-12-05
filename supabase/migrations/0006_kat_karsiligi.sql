begin;

create table public.kk_arsalar (
  id uuid primary key default gen_random_uuid(),
  mahalle text not null,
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
  sahibe_oran numeric check (sahibe_oran between 0 and 100),
  talepler text,
  sahip_ad text not null,
  sahip_tel text check (sahip_tel ~ '^5[0-9]{9}$'),
  kaynak text,
  durum text not null default 'aktif' check (durum in ('aktif', 'gorusmede', 'anlasildi', 'pasif')),
  danisman_id uuid not null default auth.uid() references public.profiles(id),
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create table public.kk_muteahhitler (
  id uuid primary key default gen_random_uuid(),
  ad_soyad text not null,
  firma text,
  telefon text check (telefon ~ '^5[0-9]{9}$'),
  aranan_bolgeler text,
  min_m2 numeric,
  max_m2 numeric,
  max_sahibe_oran numeric check (max_sahibe_oran between 0 and 100),
  tercih_kat_adedi text,
  talepler text,
  kaynak text,
  durum text not null default 'aktif' check (durum in ('aktif', 'pasif')),
  danisman_id uuid not null default auth.uid() references public.profiles(id),
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create table public.kk_sunumlar (
  id uuid primary key default gen_random_uuid(),
  arsa_id uuid not null references public.kk_arsalar(id) on delete cascade,
  muteahhit_id uuid not null references public.kk_muteahhitler(id) on delete cascade,
  tarih date not null default current_date,
  sonuc text not null check (sonuc in ('sunuldu', 'ilgilendi', 'teklif_verdi', 'reddetti', 'anlasildi')),
  teklif_oran numeric check (teklif_oran between 0 and 100),
  danisman_id uuid not null default auth.uid() references public.profiles(id),
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create index kk_sunumlar_arsa_muteahhit_idx on public.kk_sunumlar (arsa_id, muteahhit_id);
create index kk_sunumlar_muteahhit_idx on public.kk_sunumlar (muteahhit_id);

alter table public.kk_arsalar enable row level security;
revoke all on public.kk_arsalar from public, anon, authenticated;
grant select, insert, update, delete on public.kk_arsalar to authenticated;

create trigger kk_arsalar_guncellendi before update on public.kk_arsalar
for each row execute function public.kayit_guncellendi();

create policy broker_tam_erisim on public.kk_arsalar for all to authenticated
using (public.is_broker()) with check (public.is_broker());
create policy danisman_oku on public.kk_arsalar for select to authenticated
using (public.aktif_kullanici() and danisman_id = auth.uid());
create policy danisman_ekle on public.kk_arsalar for insert to authenticated
with check (public.aktif_kullanici() and danisman_id = auth.uid() and created_by = auth.uid());
create policy danisman_duzenle on public.kk_arsalar for update to authenticated
using (public.aktif_kullanici() and danisman_id = auth.uid())
with check (public.aktif_kullanici() and danisman_id = auth.uid());

alter table public.kk_muteahhitler enable row level security;
revoke all on public.kk_muteahhitler from public, anon, authenticated;
grant select, insert, update, delete on public.kk_muteahhitler to authenticated;

create trigger kk_muteahhitler_guncellendi before update on public.kk_muteahhitler
for each row execute function public.kayit_guncellendi();

create policy broker_tam_erisim on public.kk_muteahhitler for all to authenticated
using (public.is_broker()) with check (public.is_broker());
create policy danisman_oku on public.kk_muteahhitler for select to authenticated
using (public.aktif_kullanici() and danisman_id = auth.uid());
create policy danisman_ekle on public.kk_muteahhitler for insert to authenticated
with check (public.aktif_kullanici() and danisman_id = auth.uid() and created_by = auth.uid());
create policy danisman_duzenle on public.kk_muteahhitler for update to authenticated
using (public.aktif_kullanici() and danisman_id = auth.uid())
with check (public.aktif_kullanici() and danisman_id = auth.uid());

alter table public.kk_sunumlar enable row level security;
revoke all on public.kk_sunumlar from public, anon, authenticated;
grant select, insert, update, delete on public.kk_sunumlar to authenticated;

create trigger kk_sunumlar_guncellendi before update on public.kk_sunumlar
for each row execute function public.kayit_guncellendi();

create policy broker_tam_erisim on public.kk_sunumlar for all to authenticated
using (public.is_broker()) with check (public.is_broker());
create policy danisman_oku on public.kk_sunumlar for select to authenticated
using (public.aktif_kullanici() and danisman_id = auth.uid());
create policy danisman_ekle on public.kk_sunumlar for insert to authenticated
with check (public.aktif_kullanici() and danisman_id = auth.uid() and created_by = auth.uid());
create policy danisman_duzenle on public.kk_sunumlar for update to authenticated
using (public.aktif_kullanici() and danisman_id = auth.uid())
with check (public.aktif_kullanici() and danisman_id = auth.uid());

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
         r.normal_kat_m2, r.toplam_insaat_m2, r.sahibe_oran, r.talepler, r.sahip_ad,
         r.kaynak, r.durum, r.danisman_id, r.created_at, r.updated_at,
         r.created_by, p.ad_soyad, r.danisman_id = auth.uid()
  from public.kk_arsalar r
  join public.profiles p on p.id = r.danisman_id
  where public.aktif_kullanici()
  order by r.created_at desc, r.id;
$$;

revoke all on function public.kk_arsalar_ofis() from public, anon, authenticated;
grant execute on function public.kk_arsalar_ofis() to authenticated;

create function public.kk_muteahhitler_ofis()
returns table (
  id uuid,
  ad_soyad text,
  firma text,
  aranan_bolgeler text,
  min_m2 numeric,
  max_m2 numeric,
  max_sahibe_oran numeric,
  tercih_kat_adedi text,
  talepler text,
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
  select r.id, r.ad_soyad, r.firma, r.aranan_bolgeler, r.min_m2,
         r.max_m2, r.max_sahibe_oran, r.tercih_kat_adedi, r.talepler, r.kaynak,
         r.durum, r.danisman_id, r.created_at, r.updated_at, r.created_by,
         p.ad_soyad, r.danisman_id = auth.uid()
  from public.kk_muteahhitler r
  join public.profiles p on p.id = r.danisman_id
  where public.aktif_kullanici()
  order by r.created_at desc, r.id;
$$;

revoke all on function public.kk_muteahhitler_ofis() from public, anon, authenticated;
grant execute on function public.kk_muteahhitler_ofis() to authenticated;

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
  muteahhit_adi text,
  firma text,
  danisman_adi text
)
language sql stable security definer set search_path = ''
as $$
  select r.id, r.arsa_id, r.muteahhit_id, r.tarih, r.sonuc,
         r.teklif_oran, r.danisman_id, r.notlar, r.created_at, r.updated_at,
         r.created_by, a.mahalle, a.ada, a.parsel, m.ad_soyad,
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
