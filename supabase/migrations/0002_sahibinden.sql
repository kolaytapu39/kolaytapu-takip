begin;

create function public.baslik_norm(t text) returns text
language sql immutable strict set search_path = '' as $$
  select regexp_replace(
    regexp_replace(lower(translate(t, 'İI', 'iı')), 'kolaytapu(''?dan)?', '', 'g'),
    '[^[:alnum:]]', '', 'g'
  );
$$;

create table public.sahibinden_ilanlar (
  id uuid primary key default gen_random_uuid(),
  kaynak_kodu text unique not null check (btrim(kaynak_kodu) <> ''),
  ilan_no text,
  baslik text not null check (btrim(baslik) <> ''),
  baslik_norm text not null,
  fiyat numeric,
  para_birimi text,
  fiyat_metin text,
  kategori text,
  emlak_turu text,
  islem_turu text,
  alt_tur text,
  adres text,
  enlem numeric,
  boylam numeric,
  oda_sayisi text,
  m2_brut numeric,
  m2_net numeric,
  kapak_yolu text,
  kapak_kaynak_adi text,
  gorsel_sayisi int not null default 0,
  danisman_adi text,
  danisman_id uuid references public.profiles(id) on delete set null,
  aktif boolean not null default true,
  ilk_gorulme timestamptz not null default now(),
  son_gorulme timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  arama_metin text generated always as (
    lower(translate(coalesce(baslik, '') || ' ' || coalesce(adres, '') || ' ' || coalesce(ilan_no, ''),
      'ÇĞİIÖŞÜçğıöşü', 'CGiiOSUcgiosu'))
  ) stored
);

create table public.sahibinden_danisman_eslesme (
  id uuid primary key default gen_random_uuid(),
  ilan_no text,
  baslik text not null,
  baslik_norm text not null,
  danisman_adi text not null check (btrim(danisman_adi) <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

create index sahibinden_ilan_baslik_idx on public.sahibinden_ilanlar(baslik_norm);
create index sahibinden_ilan_durum_idx on public.sahibinden_ilanlar(aktif, ilk_gorulme desc, id);
create index sahibinden_eslesme_baslik_idx on public.sahibinden_danisman_eslesme(baslik_norm);

create function public.sahibinden_baslik_hazirla() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.baslik_norm := public.baslik_norm(new.baslik);
  return new;
end;
$$;

create trigger sahibinden_ilan_baslik before insert or update of baslik, baslik_norm
on public.sahibinden_ilanlar for each row execute function public.sahibinden_baslik_hazirla();
create trigger sahibinden_eslesme_baslik before insert or update of baslik, baslik_norm
on public.sahibinden_danisman_eslesme for each row execute function public.sahibinden_baslik_hazirla();

create trigger sahibinden_ilan_guncellendi before update on public.sahibinden_ilanlar
for each row execute function public.kayit_guncellendi();
create trigger sahibinden_eslesme_guncellendi before update on public.sahibinden_danisman_eslesme
for each row execute function public.kayit_guncellendi();

create function public.sahibinden_danisman_bagla() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.danisman_adi := nullif(btrim(new.danisman_adi), '');
  select p.id into new.danisman_id
  from public.profiles p
  where lower(translate(btrim(p.ad_soyad), 'İI', 'iı')) = lower(translate(new.danisman_adi, 'İI', 'iı'))
     or lower(btrim(p.ad_soyad)) = lower(new.danisman_adi)
  order by p.aktif desc, p.id
  limit 1;
  return new;
end;
$$;

create trigger sahibinden_ilan_danisman before insert or update of danisman_adi
on public.sahibinden_ilanlar for each row execute function public.sahibinden_danisman_bagla();

alter table public.sahibinden_ilanlar enable row level security;
alter table public.sahibinden_danisman_eslesme enable row level security;
revoke all on public.sahibinden_ilanlar, public.sahibinden_danisman_eslesme from public, anon, authenticated;
grant select, insert, update, delete on public.sahibinden_ilanlar, public.sahibinden_danisman_eslesme to authenticated;

create policy aktif_kullanici_oku on public.sahibinden_ilanlar for select to authenticated
using (public.aktif_kullanici());
create policy broker_tam_erisim on public.sahibinden_ilanlar for all to authenticated
using (public.is_broker()) with check (public.is_broker());
create policy broker_tam_erisim on public.sahibinden_danisman_eslesme for all to authenticated
using (public.is_broker()) with check (public.is_broker());

insert into storage.buckets (id, name, public, allowed_mime_types)
values ('ilan-kapaklari', 'ilan-kapaklari', true, array['image/jpeg']);

create policy ilan_kapaklari_broker_oku on storage.objects for select to authenticated
using (bucket_id = 'ilan-kapaklari' and public.is_broker());
create policy ilan_kapaklari_broker_ekle on storage.objects for insert to authenticated
with check (bucket_id = 'ilan-kapaklari' and public.is_broker());
create policy ilan_kapaklari_broker_guncelle on storage.objects for update to authenticated
using (bucket_id = 'ilan-kapaklari' and public.is_broker())
with check (bucket_id = 'ilan-kapaklari' and public.is_broker());
create policy ilan_kapaklari_broker_sil on storage.objects for delete to authenticated
using (bucket_id = 'ilan-kapaklari' and public.is_broker());

-- Dosyada kendi kaynak koduyla bulunan ilanlar başlık eşleşmesine ayrılmaz.
create function public.sahibinden_ilan_eslestir(
  kod text, baslik_anahtari text, dosya_kodlari text[], kullanilan uuid[]
) returns public.sahibinden_ilanlar
language sql stable set search_path = '' as $$
  select i.*
  from public.sahibinden_ilanlar i
  where i.kaynak_kodu = kod
     or (baslik_anahtari <> '' and i.baslik_norm = baslik_anahtari
         and i.kaynak_kodu <> all(dosya_kodlari) and i.id <> all(kullanilan))
  order by (i.kaynak_kodu = kod) desc, i.aktif desc, i.son_gorulme desc, i.id
  limit 1;
$$;

-- ZIP yüklemesinden önce aynı fotoğrafa sahip kapakları belirle.
create function public.sahibinden_mevcut_kapaklar(ilanlar jsonb)
returns table(kaynak_kodu text, kapak_kaynak_adi text)
language plpgsql stable set search_path = '' as $$
declare
  gelen record;
  mevcut public.sahibinden_ilanlar;
  kaynaklar text[];
  kullanilan uuid[] := '{}';
begin
  if not public.is_broker() then
    raise exception 'Kapak eşleştirmesi yalnızca broker tarafından yapılabilir.' using errcode = '42501';
  end if;

  select coalesce(array_agg(i.kaynak_kodu), '{}') into kaynaklar
  from jsonb_to_recordset(ilanlar) as i(kaynak_kodu text);

  for gelen in select * from jsonb_to_recordset(ilanlar) as i(kaynak_kodu text, baslik text) loop
    mevcut := public.sahibinden_ilan_eslestir(gelen.kaynak_kodu, public.baslik_norm(gelen.baslik), kaynaklar, kullanilan);
    if mevcut.id is not null then
      kullanilan := array_append(kullanilan, mevcut.id);
      if mevcut.kapak_yolu is not null and mevcut.kapak_kaynak_adi is not null then
        kaynak_kodu := gelen.kaynak_kodu;
        kapak_kaynak_adi := mevcut.kapak_kaynak_adi;
        return next;
      end if;
    end if;
  end loop;
end;
$$;

create function public.sahibinden_ice_aktar(ilanlar jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  ilan jsonb;
  gelen public.sahibinden_ilanlar;
  mevcut public.sahibinden_ilanlar;
  baslik_anahtari text;
  eslesen_ad text;
  eslesen_no text;
  aktarilan uuid[] := '{}';
  kaynaklar text[];
  yeni int := 0;
  guncellenen int := 0;
  pasife_alinan int;
  danismansiz jsonb;
begin
  if not public.is_broker() then
    raise exception 'İçe aktarma yalnızca broker tarafından yapılabilir.' using errcode = '42501';
  end if;
  if jsonb_typeof(ilanlar) is distinct from 'array' then
    raise exception 'İlanlar bir liste olmalıdır.' using errcode = '22023';
  end if;

  lock table public.sahibinden_ilanlar in share row exclusive mode;
  select coalesce(array_agg(i.kaynak_kodu), '{}') into kaynaklar
  from jsonb_to_recordset(ilanlar) as i(kaynak_kodu text);

  if cardinality(kaynaklar) <> (select count(distinct kod) from unnest(kaynaklar) as k(kod)) then
    raise exception 'Kaynak kodları eksik veya tekrarlanıyor.' using errcode = '22023';
  end if;

  for ilan in select value from jsonb_array_elements(ilanlar) loop
    gelen := jsonb_populate_record(null::public.sahibinden_ilanlar, ilan);
    baslik_anahtari := public.baslik_norm(gelen.baslik);
    mevcut := public.sahibinden_ilan_eslestir(gelen.kaynak_kodu, baslik_anahtari, kaynaklar, aktarilan);

    eslesen_ad := null;
    eslesen_no := null;
    if mevcut.danisman_adi is null and baslik_anahtari <> '' then
      select min(btrim(e.danisman_adi)),
             case when count(distinct nullif(btrim(e.ilan_no), '')) = 1 then min(nullif(btrim(e.ilan_no), '')) end
      into eslesen_ad, eslesen_no
      from public.sahibinden_danisman_eslesme e
      where e.baslik_norm = baslik_anahtari
      having count(distinct lower(translate(btrim(e.danisman_adi), 'İI', 'iı'))) = 1;
    end if;

    insert into public.sahibinden_ilanlar as i (
      id, kaynak_kodu, ilan_no, baslik, fiyat, para_birimi, fiyat_metin, kategori, emlak_turu,
      islem_turu, alt_tur, adres, enlem, boylam, oda_sayisi, m2_brut, m2_net, kapak_yolu,
      kapak_kaynak_adi, gorsel_sayisi, danisman_adi
    ) values (
      coalesce(mevcut.id, gen_random_uuid()), gelen.kaynak_kodu, coalesce(mevcut.ilan_no, eslesen_no),
      gelen.baslik, gelen.fiyat, gelen.para_birimi, gelen.fiyat_metin, gelen.kategori, gelen.emlak_turu,
      gelen.islem_turu, gelen.alt_tur, gelen.adres, gelen.enlem, gelen.boylam, gelen.oda_sayisi,
      gelen.m2_brut, gelen.m2_net, gelen.kapak_yolu, gelen.kapak_kaynak_adi,
      coalesce(gelen.gorsel_sayisi, 0), coalesce(mevcut.danisman_adi, eslesen_ad)
    )
    on conflict (id) do update set
      kaynak_kodu = excluded.kaynak_kodu, ilan_no = excluded.ilan_no, baslik = excluded.baslik,
      fiyat = excluded.fiyat, para_birimi = excluded.para_birimi, fiyat_metin = excluded.fiyat_metin,
      kategori = excluded.kategori, emlak_turu = excluded.emlak_turu, islem_turu = excluded.islem_turu,
      alt_tur = excluded.alt_tur, adres = excluded.adres, enlem = excluded.enlem, boylam = excluded.boylam,
      oda_sayisi = excluded.oda_sayisi, m2_brut = excluded.m2_brut, m2_net = excluded.m2_net,
      kapak_yolu = case when ilan ? 'kapak_yolu' then excluded.kapak_yolu else i.kapak_yolu end,
      kapak_kaynak_adi = case when ilan ? 'kapak_kaynak_adi' then excluded.kapak_kaynak_adi else i.kapak_kaynak_adi end,
      gorsel_sayisi = excluded.gorsel_sayisi, danisman_adi = excluded.danisman_adi,
      aktif = true, son_gorulme = now()
    returning i.id into gelen.id;

    aktarilan := array_append(aktarilan, gelen.id);
    if mevcut.id is null then yeni := yeni + 1;
    else guncellenen := guncellenen + 1;
    end if;
  end loop;

  update public.sahibinden_ilanlar set aktif = false where aktif and id <> all(aktarilan);
  get diagnostics pasife_alinan = row_count;

  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'baslik', baslik) order by baslik, id), '[]')
  into danismansiz from public.sahibinden_ilanlar where id = any(aktarilan) and danisman_adi is null;
  return jsonb_build_object('yeni', yeni, 'guncellenen', guncellenen, 'pasife_alinan', pasife_alinan, 'danismansiz', danismansiz);
end;
$$;

revoke all on function public.baslik_norm(text), public.sahibinden_baslik_hazirla(),
  public.sahibinden_danisman_bagla(), public.sahibinden_ilan_eslestir(text, text, text[], uuid[]),
  public.sahibinden_mevcut_kapaklar(jsonb), public.sahibinden_ice_aktar(jsonb) from public, anon, authenticated;
grant execute on function public.baslik_norm(text), public.sahibinden_ilan_eslestir(text, text, text[], uuid[]),
  public.sahibinden_mevcut_kapaklar(jsonb), public.sahibinden_ice_aktar(jsonb) to authenticated;

commit;
