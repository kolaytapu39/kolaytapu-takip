begin;

create sequence public.portfoy_numarasi;

create table public.profiles (
  id uuid primary key default gen_random_uuid() references auth.users(id) on delete cascade,
  ad_soyad text not null,
  email text not null unique,
  telefon text check (telefon ~ '^5[0-9]{9}$'),
  rol text not null default 'danisman' check (rol in ('broker','danisman')),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create table public.portfoyler (
  id uuid primary key default gen_random_uuid(),
  portfoy_no text not null unique default ('KT-' || to_char(nextval('public.portfoy_numarasi'), 'FM9999999999999990000')),
  baslik text not null check (btrim(baslik) <> ''),
  kategori text not null check (kategori in ('konut','ticari','arsa','tarla')),
  islem_tipi text not null check (islem_tipi in ('satilik','kiralik')),
  mahalle text,
  adres text,
  ada_parsel text,
  fiyat numeric check (fiyat >= 0),
  m2 numeric check (m2 >= 0),
  oda_sayisi text,
  ilan_linki text,
  mal_sahibi_ad text,
  mal_sahibi_tel text check (mal_sahibi_tel ~ '^5[0-9]{9}$'),
  sorumlu_id uuid references public.profiles(id) default auth.uid(),
  durum text not null default 'aktif' check (durum in ('aktif','opsiyonlu','satildi','kiralandi','pasif')),
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create table public.musteriler (
  id uuid primary key default gen_random_uuid(),
  ad_soyad text not null check (btrim(ad_soyad) <> ''),
  telefon text not null unique check (telefon ~ '^5[0-9]{9}$'),
  kaynak text check (kaynak in ('sahibinden','emlakjet','hepsiemlak','instagram','referans','ofis','tabela','diger')),
  aradigi text check (aradigi in ('konut','ticari','arsa','tarla')),
  islem_tipi text check (islem_tipi in ('satin_alma','kiralama')),
  butce_min numeric check (butce_min >= 0),
  butce_max numeric check (butce_max >= butce_min and butce_max >= 0),
  bolge_tercihi text,
  oda_tercihi text,
  sicaklik text check (sicaklik in ('sicak','ilik','soguk')),
  durum text not null default 'aktif' check (durum in ('aktif','kazanildi','kaybedildi')),
  sonraki_takip date,
  danisman_id uuid not null references public.profiles(id) default auth.uid(),
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create table public.gosterimler (
  id uuid primary key default gen_random_uuid(),
  tarih timestamptz not null default now(),
  portfoy_id uuid references public.portfoyler(id) on delete cascade,
  disaridan_adres text,
  musteri_id uuid not null references public.musteriler(id) on delete cascade,
  danisman_id uuid not null references public.profiles(id) default auth.uid(),
  ilgi smallint not null check (ilgi between 1 and 5),
  musteri_yorumu text,
  sonuc text not null check (sonuc in ('dusunuyor','begendi','begenmedi','tekrar_gezecek','teklif_verdi')),
  teklif_tutari numeric check (teklif_tutari >= 0),
  takip_tarihi date,
  notlar text,
  check ((portfoy_id is not null and disaridan_adres is null)
      or (portfoy_id is null and nullif(btrim(disaridan_adres), '') is not null)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create table public.satislar (
  id uuid primary key default gen_random_uuid(),
  portfoy_id uuid not null references public.portfoyler(id) on delete cascade,
  musteri_id uuid not null references public.musteriler(id) on delete cascade,
  danisman_id uuid not null references public.profiles(id) default auth.uid(),
  islem_tipi text not null check (islem_tipi in ('satis','kiralama')),
  tutar numeric not null check (tutar >= 0),
  alici_komisyon numeric not null default 0 check (alici_komisyon >= 0),
  satici_komisyon numeric not null default 0 check (satici_komisyon >= 0),
  danisman_payi_yuzde numeric not null default 0 check (danisman_payi_yuzde between 0 and 100),
  kapora_tarihi date,
  tapu_tarihi date,
  durum text not null default 'kapora' check (durum in ('kapora','tapu_bekleniyor','tamamlandi','iptal')),
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);


create function public.is_broker() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and aktif and rol = 'broker');
$$;

create function public.aktif_kullanici() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and aktif);
$$;

-- Portföy filtresinde yalnızca danışman kimliği ve adı paylaşılır.
create function public.ofis_danismanlari() returns table(id uuid, ad_soyad text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.ad_soyad from public.profiles p
  where public.aktif_kullanici()
    and (public.is_broker() or p.aktif or exists (
      select 1 from public.portfoyler where sorumlu_id = p.id
    ))
  order by p.ad_soyad, p.id;
$$;

create function public.musteri_telefon_kontrol(tel text) returns text
language sql stable security definer set search_path = '' as $$
  select p.ad_soyad
  from public.musteriler m join public.profiles p on p.id = m.danisman_id
  where public.aktif_kullanici() and m.danisman_id <> auth.uid()
    and m.telefon = regexp_replace(regexp_replace(tel, '[^0-9]', '', 'g'), '^(90|0)(?=5[0-9]{9}$)', '');
$$;

-- Ortak portföy listesinde mal sahibi kolonlarına erişim kapalıdır.
create function public.portfoy_mal_sahibi(portfoy uuid)
returns table(mal_sahibi_ad text, mal_sahibi_tel text)
language sql stable security definer set search_path = '' as $$
  select p.mal_sahibi_ad, p.mal_sahibi_tel from public.portfoyler p
  where p.id = portfoy and public.aktif_kullanici()
    and (public.is_broker() or p.sorumlu_id = auth.uid());
$$;

create function public.profil_olustur() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, ad_soyad, email, created_by)
  values (new.id, split_part(new.email, '@', 1), new.email, null);
  return new;
end;
$$;
create trigger auth_profil_olustur after insert on auth.users
for each row execute function public.profil_olustur();

insert into public.profiles (id, ad_soyad, email, created_by)
select id, split_part(email, '@', 1), email, null from auth.users where email is not null;

create function public.kayit_guncellendi() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create function public.gosterim_musteri_takibi() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.musteri_id = old.musteri_id and new.takip_tarihi is not distinct from old.takip_tarihi then
      return new;
    end if;
  end if;
  update public.musteriler set sonraki_takip = new.takip_tarihi
  where id = new.musteri_id;
  return new;
end;
$$;
create trigger gosterim_musteri_takibi after insert or update of musteri_id, takip_tarihi
on public.gosterimler for each row execute function public.gosterim_musteri_takibi();

create function public.satis_portfoy_durumu() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.portfoyler set durum = case new.islem_tipi when 'satis' then 'satildi' else 'kiralandi' end
  where id = new.portfoy_id;
  return new;
end;
$$;
create trigger satis_portfoy_durumu after insert or update of durum, portfoy_id, islem_tipi
on public.satislar for each row when (new.durum = 'tamamlandi')
execute function public.satis_portfoy_durumu();

create view public.satis_komisyonlari with (security_invoker = true) as
select *,
  alici_komisyon + satici_komisyon as toplam_komisyon,
  (alici_komisyon + satici_komisyon) * danisman_payi_yuzde / 100 as danisman_hakedis,
  (alici_komisyon + satici_komisyon) * (100 - danisman_payi_yuzde) / 100 as ofis_payi
from public.satislar;

create index portfoy_sorumlu_idx on public.portfoyler(sorumlu_id);
create index musteri_danisman_takip_idx on public.musteriler(danisman_id, sonraki_takip);
create index gosterim_danisman_tarih_idx on public.gosterimler(danisman_id, tarih desc);
create index gosterim_musteri_tarih_idx on public.gosterimler(musteri_id, tarih desc);
create index gosterim_portfoy_tarih_idx on public.gosterimler(portfoy_id, tarih desc);
create index satis_danisman_idx on public.satislar(danisman_id);

grant usage on schema public to authenticated;
revoke all on sequence public.portfoy_numarasi from public, anon, authenticated;
grant usage on sequence public.portfoy_numarasi to authenticated;
revoke all on public.satis_komisyonlari from public, anon, authenticated;
grant select on public.satis_komisyonlari to authenticated;
revoke all on function public.ofis_danismanlari() from public, anon, authenticated;
revoke all on function public.is_broker() from public, anon, authenticated;
revoke all on function public.aktif_kullanici() from public, anon, authenticated;
revoke all on function public.musteri_telefon_kontrol(text) from public, anon, authenticated;
revoke all on function public.portfoy_mal_sahibi(uuid) from public, anon, authenticated;
revoke all on function public.profil_olustur() from public, anon, authenticated;
revoke all on function public.kayit_guncellendi() from public, anon, authenticated;
revoke all on function public.gosterim_musteri_takibi() from public, anon, authenticated;
revoke all on function public.satis_portfoy_durumu() from public, anon, authenticated;
grant execute on function public.ofis_danismanlari() to authenticated;
grant execute on function public.is_broker() to authenticated;
grant execute on function public.aktif_kullanici() to authenticated;
grant execute on function public.musteri_telefon_kontrol(text) to authenticated;
grant execute on function public.portfoy_mal_sahibi(uuid) to authenticated;

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
create trigger profiles_guncellendi before update on public.profiles
for each row execute function public.kayit_guncellendi();
create policy broker_tam_erisim on public.profiles for all to authenticated
using (public.is_broker()) with check (public.is_broker());
grant select, insert, update, delete on public.profiles to authenticated;
create policy profil_oku on public.profiles for select to authenticated
using (id = auth.uid());

alter table public.portfoyler enable row level security;
revoke all on public.portfoyler from public, anon, authenticated;
create trigger portfoyler_guncellendi before update on public.portfoyler
for each row execute function public.kayit_guncellendi();
create policy broker_tam_erisim on public.portfoyler for all to authenticated
using (public.is_broker()) with check (public.is_broker());
grant select (id, portfoy_no, baslik, kategori, islem_tipi, mahalle, adres, ada_parsel, fiyat, m2, oda_sayisi, ilan_linki, sorumlu_id, durum, notlar, created_at, updated_at, created_by) on public.portfoyler to authenticated;
grant insert, update, delete on public.portfoyler to authenticated;
create policy danisman_oku on public.portfoyler for select to authenticated using (public.aktif_kullanici());
create policy danisman_ekle on public.portfoyler for insert to authenticated
with check (((public.aktif_kullanici() and sorumlu_id = auth.uid())) and created_by = auth.uid());
create policy danisman_duzenle on public.portfoyler for update to authenticated
using (((public.aktif_kullanici() and sorumlu_id = auth.uid()))) with check (((public.aktif_kullanici() and sorumlu_id = auth.uid())));

alter table public.musteriler enable row level security;
revoke all on public.musteriler from public, anon, authenticated;
create trigger musteriler_guncellendi before update on public.musteriler
for each row execute function public.kayit_guncellendi();
create policy broker_tam_erisim on public.musteriler for all to authenticated
using (public.is_broker()) with check (public.is_broker());
grant select, insert, update, delete on public.musteriler to authenticated;
create policy danisman_oku on public.musteriler for select to authenticated using ((public.aktif_kullanici() and danisman_id = auth.uid()));
create policy danisman_ekle on public.musteriler for insert to authenticated
with check (((public.aktif_kullanici() and danisman_id = auth.uid())) and created_by = auth.uid());
create policy danisman_duzenle on public.musteriler for update to authenticated
using (((public.aktif_kullanici() and danisman_id = auth.uid()))) with check (((public.aktif_kullanici() and danisman_id = auth.uid())));

alter table public.gosterimler enable row level security;
revoke all on public.gosterimler from public, anon, authenticated;
create trigger gosterimler_guncellendi before update on public.gosterimler
for each row execute function public.kayit_guncellendi();
create policy broker_tam_erisim on public.gosterimler for all to authenticated
using (public.is_broker()) with check (public.is_broker());
grant select, insert, update, delete on public.gosterimler to authenticated;
create policy danisman_oku on public.gosterimler for select to authenticated using ((public.aktif_kullanici() and danisman_id = auth.uid()));
create policy danisman_ekle on public.gosterimler for insert to authenticated
with check (((public.aktif_kullanici() and danisman_id = auth.uid()) and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid())) and created_by = auth.uid());
create policy danisman_duzenle on public.gosterimler for update to authenticated
using (((public.aktif_kullanici() and danisman_id = auth.uid()) and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid()))) with check (((public.aktif_kullanici() and danisman_id = auth.uid()) and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid())));

alter table public.satislar enable row level security;
revoke all on public.satislar from public, anon, authenticated;
create trigger satislar_guncellendi before update on public.satislar
for each row execute function public.kayit_guncellendi();
create policy broker_tam_erisim on public.satislar for all to authenticated
using (public.is_broker()) with check (public.is_broker());
grant select, insert, update, delete on public.satislar to authenticated;
create policy danisman_oku on public.satislar for select to authenticated using ((public.aktif_kullanici() and danisman_id = auth.uid()));
create policy danisman_ekle on public.satislar for insert to authenticated
with check (((public.aktif_kullanici() and danisman_id = auth.uid()) and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid())) and created_by = auth.uid());
create policy danisman_duzenle on public.satislar for update to authenticated
using ((((public.aktif_kullanici() and danisman_id = auth.uid()) and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid())) and durum <> 'tamamlandi')) with check (((public.aktif_kullanici() and danisman_id = auth.uid()) and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid())));

commit;
