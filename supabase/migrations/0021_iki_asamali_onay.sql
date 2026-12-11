begin;

alter table public.satislar
  add column beklenen_tarih date,
  add column onaylandi_at timestamptz,
  add column onaylayan_id uuid references public.profiles(id) on delete set null,
  add column tahsil_tarihi date,
  drop constraint satislar_durum_check,
  alter column durum set default 'onay_bekliyor';

-- Dönüşüm iş kayıtlarının zaman damgalarına dokunmaz.
alter table public.satislar disable trigger satislar_guncellendi;
alter table public.satislar disable trigger satis_tamamlanma_tarihi;
update public.satislar set durum = 'onay_bekliyor', beklenen_tarih = tapu_tarihi
where durum in ('kapora', 'tapu_bekleniyor');
alter table public.satislar enable trigger satis_tamamlanma_tarihi;
alter table public.satislar enable trigger satislar_guncellendi;
alter table public.satislar add constraint satislar_durum_check
  check (durum in ('onay_bekliyor', 'onaylandi', 'tamamlandi', 'iptal')
    and (durum <> 'onaylandi' or beklenen_tarih is not null));

create index satis_beklenen_tarih_idx on public.satislar (beklenen_tarih) where durum = 'onaylandi';

create or replace function public.satis_onay_yetkisi() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if new.durum <> 'onay_bekliyor' or new.beklenen_tarih is null
      or new.onaylandi_at is not null or new.onaylayan_id is not null or new.tahsil_tarihi is not null then
      raise exception 'Onay, tahsilat ve iptal için ilgili işlemi kullanın.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' and old.durum <> 'onay_bekliyor' then
      raise exception 'Onaylanmış işlem doğrudan düzenlenemez.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.satis_tamamlanma_tarihi() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.durum <> 'tamamlandi' then
    new.tamamlanma_tarihi := null;
  elsif tg_op = 'UPDATE' and old.durum = 'tamamlandi' then
    new.tamamlanma_tarihi := old.tamamlanma_tarihi;
  elsif new.tahsil_tarihi is not null and new.tahsil_tarihi <> (now() at time zone 'Europe/Istanbul')::date then
    new.tamamlanma_tarihi := new.tahsil_tarihi::timestamp at time zone 'Europe/Istanbul';
  else
    new.tamamlanma_tarihi := now();
  end if;
  return new;
end;
$$;

create or replace view public.satis_komisyonlari with (security_invoker = true) as
select id, portfoy_id, musteri_id, danisman_id, islem_tipi, tutar, alici_komisyon,
  satici_komisyon, danisman_payi_yuzde, kapora_tarihi, tapu_tarihi, durum, notlar,
  created_at, updated_at, created_by,
  alici_komisyon + satici_komisyon as toplam_komisyon,
  (alici_komisyon + satici_komisyon) * danisman_payi_yuzde / 100 as danisman_hakedis,
  (alici_komisyon + satici_komisyon) * (100 - danisman_payi_yuzde) / 100 as ofis_payi,
  tamamlanma_tarihi, beklenen_tarih, onaylandi_at, onaylayan_id, tahsil_tarihi
from public.satislar;

drop function public.danisman_satislarim();
create function public.danisman_satislarim()
returns table (
  id uuid, portfoy_id uuid, portfoy_baslik text, kapak_yolu text, musteri_id uuid, musteri_adi text,
  islem_tipi text, tutar numeric, durum text, kapora_tarihi date, tapu_tarihi date,
  tamamlanma_tarihi timestamptz, created_at timestamptz, danisman_hakedis numeric, notlar text, duzeltildi boolean, beklenen_tarih date, tahsil_tarihi date
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.portfoy_id, p.baslik, i.kapak_yolu, m.id, m.ad_soyad, s.islem_tipi, s.tutar, s.durum,
    s.kapora_tarihi, s.tapu_tarihi, s.tamamlanma_tarihi, s.created_at,
    case when s.durum in ('onaylandi', 'tamamlandi') then s.danisman_hakedis end, s.notlar,
    exists (select 1 from public.satis_duzeltmeleri d where d.satis_id = s.id), s.beklenen_tarih, s.tahsil_tarihi
  from public.satis_komisyonlari s
  join public.portfoyler p on p.id = s.portfoy_id
  left join public.sahibinden_ilanlar i on i.id = p.sahibinden_ilan_id
  left join public.musteriler m on m.id = s.musteri_id and m.danisman_id = auth.uid()
  where s.danisman_id = auth.uid() and public.aktif_kullanici();
$$;

create or replace function public.danisman_satis_kaydet(p_satis uuid, p_degerler jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  kayit public.satislar;
  satis_id uuid;
  izinli_alanlar text[] := array['portfoy_id', 'musteri_id', 'islem_tipi', 'tutar', 'durum', 'beklenen_tarih', 'kapora_tarihi', 'tapu_tarihi', 'notlar'];
begin
  if not public.aktif_kullanici() or public.is_broker() then
    raise exception 'Danışman yetkisi gerekir.' using errcode = '42501';
  end if;
  if p_satis is null then
    izinli_alanlar := izinli_alanlar || array['alici_komisyon', 'satici_komisyon'];
  end if;
  if jsonb_typeof(p_degerler) is distinct from 'object' or p_degerler - izinli_alanlar <> '{}'::jsonb then
    raise exception 'Geçersiz işlem alanları.' using errcode = '22023';
  end if;
  kayit := jsonb_populate_record(null::public.satislar, p_degerler);
  if kayit.durum is distinct from 'onay_bekliyor' or kayit.beklenen_tarih is null or
     not exists (select 1 from public.musteriler m where m.id = kayit.musteri_id and m.danisman_id = auth.uid()) then
    raise exception 'İşlem durumu veya müşteri uygun değil.' using errcode = '42501';
  end if;
  if p_satis is null then
    insert into public.satislar (
      portfoy_id, musteri_id, islem_tipi, tutar, durum, beklenen_tarih, kapora_tarihi, tapu_tarihi, notlar,
      alici_komisyon, satici_komisyon, danisman_payi_yuzde
    )
    select kayit.portfoy_id, kayit.musteri_id, kayit.islem_tipi, kayit.tutar, kayit.durum, kayit.beklenen_tarih,
      kayit.kapora_tarihi, kayit.tapu_tarihi, kayit.notlar, coalesce(kayit.alici_komisyon, 0),
      coalesce(kayit.satici_komisyon, 0), coalesce(p.varsayilan_danisman_payi_yuzde, 0)
    from public.profiles p where p.id = auth.uid()
    returning id into satis_id;
  else
    update public.satislar s set
      portfoy_id = kayit.portfoy_id, musteri_id = kayit.musteri_id, islem_tipi = kayit.islem_tipi,
      tutar = kayit.tutar, durum = kayit.durum, beklenen_tarih = kayit.beklenen_tarih, kapora_tarihi = kayit.kapora_tarihi,
      tapu_tarihi = kayit.tapu_tarihi, notlar = kayit.notlar
    where s.id = p_satis and s.danisman_id = auth.uid() and s.durum = 'onay_bekliyor'
      and exists (select 1 from public.musteriler m where m.id = s.musteri_id and m.danisman_id = auth.uid())
    returning s.id into satis_id;
  end if;
  if satis_id is null then
    raise exception 'İşlem düzenlenemedi.' using errcode = '42501';
  end if;
  return satis_id;
end;
$$;

create function public.satis_tutar_gecmisini_yaz(onceki public.satislar, sonraki public.satislar, neden text)
returns void language plpgsql set search_path = '' as $$
begin
  insert into public.satis_duzeltmeleri (satis_id, alan, eski_deger, yeni_deger, gerekce)
  select onceki.id, alan, eski, yeni, neden
  from (values
    ('tutar', onceki.tutar, sonraki.tutar),
    ('alici_komisyon', onceki.alici_komisyon, sonraki.alici_komisyon),
    ('satici_komisyon', onceki.satici_komisyon, sonraki.satici_komisyon),
    ('danisman_payi_yuzde', onceki.danisman_payi_yuzde, sonraki.danisman_payi_yuzde)
  ) degisim(alan, eski, yeni)
  where eski is distinct from yeni;
  if found then
    insert into public.satis_hakedis_duzeltmeleri (satis_id, created_at, eski_deger, yeni_deger, gerekce)
    values (onceki.id, clock_timestamp(),
      (onceki.alici_komisyon + onceki.satici_komisyon) * onceki.danisman_payi_yuzde / 100,
      (sonraki.alici_komisyon + sonraki.satici_komisyon) * sonraki.danisman_payi_yuzde / 100, neden);
  end if;
end;
$$;
revoke all on function public.satis_tutar_gecmisini_yaz(public.satislar, public.satislar, text)
  from public, anon, authenticated;

create or replace function public.satis_onay_yaz(p_satis uuid, p_degerler jsonb, p_duzelt boolean, p_gerekce text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  onceki public.satislar;
  sonraki public.satislar;
  neden text := regexp_replace(p_gerekce, '^[[:space:]]+|[[:space:]]+$', '', 'g');
begin
  if not public.is_broker() then
    raise exception 'Bu işlem broker yetkisi gerektirir.' using errcode = '42501';
  end if;
  if p_duzelt and (neden is null or char_length(neden) not between 3 and 500) then
    raise exception 'Gerekçe 3–500 karakter olmalıdır.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_degerler) is distinct from 'object' or
     p_degerler - array['tutar', 'alici_komisyon', 'satici_komisyon', 'danisman_payi_yuzde', 'tapu_tarihi', 'notlar'] <> '{}'::jsonb then
    raise exception 'Geçersiz satış alanları.' using errcode = '22023';
  end if;
  select * into onceki from public.satislar where id = p_satis for update;
  if not found then
    raise exception 'Satış bulunamadı.' using errcode = 'P0002';
  end if;
  if not p_duzelt or onceki.durum <> 'tamamlandi' then
    raise exception 'Satış durumu bu işleme uygun değil.' using errcode = '22023';
  end if;

  sonraki := jsonb_populate_record(onceki, p_degerler);
  update public.satislar set
    tutar = sonraki.tutar, alici_komisyon = sonraki.alici_komisyon,
    satici_komisyon = sonraki.satici_komisyon, danisman_payi_yuzde = sonraki.danisman_payi_yuzde,
    tapu_tarihi = sonraki.tapu_tarihi, notlar = sonraki.notlar
  where id = p_satis returning * into sonraki;
  perform public.satis_tutar_gecmisini_yaz(onceki, sonraki, neden);
  return p_satis;
end;
$$;

create function public.satis_islem_kilitle(p_satis uuid, p_durum text)
returns public.satislar language plpgsql security definer set search_path = '' as $$
declare kayit public.satislar;
begin
  if not public.is_broker() then
    raise exception 'Bu işlem broker yetkisi gerektirir.' using errcode = '42501';
  end if;
  select * into kayit from public.satislar where id = p_satis for update;
  if not found then
    raise exception 'İşlem bulunamadı.' using errcode = 'P0002';
  end if;
  if kayit.durum <> p_durum then
    raise exception 'Satış durumu bu işleme uygun değil.' using errcode = '22023';
  end if;
  return kayit;
end;
$$;
revoke all on function public.satis_islem_kilitle(uuid, text) from public, anon, authenticated;

create or replace function public.satis_onayla(p_satis uuid, p_degerler jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  kayit public.satislar := public.satis_islem_kilitle(p_satis, 'onay_bekliyor');
begin
  if jsonb_typeof(p_degerler) is distinct from 'object' or
    p_degerler - array['tutar', 'alici_komisyon', 'satici_komisyon', 'danisman_payi_yuzde', 'beklenen_tarih', 'notlar'] <> '{}'::jsonb then
    raise exception 'Geçersiz satış alanları.' using errcode = '22023';
  end if;
  kayit := jsonb_populate_record(kayit, p_degerler);
  if kayit.beklenen_tarih is null then
    raise exception 'Beklenen tarih zorunludur.' using errcode = '22023';
  end if;
  update public.satislar set tutar = kayit.tutar, alici_komisyon = kayit.alici_komisyon,
    satici_komisyon = kayit.satici_komisyon, danisman_payi_yuzde = kayit.danisman_payi_yuzde,
    beklenen_tarih = kayit.beklenen_tarih, notlar = kayit.notlar, durum = 'onaylandi',
    onaylandi_at = now(), onaylayan_id = auth.uid()
  where id = p_satis;
  return p_satis;
end;
$$;

create function public.satis_tahsil_et(p_satis uuid, p_degerler jsonb, p_tahsil_tarihi date)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  onceki public.satislar := public.satis_islem_kilitle(p_satis, 'onaylandi');
  sonraki public.satislar;
  neden constant text := 'tahsilatta düzeltildi';
begin
  if p_tahsil_tarihi is null or p_tahsil_tarihi > (now() at time zone 'Europe/Istanbul')::date then
    raise exception 'Geçerli bir tahsil tarihi seçin.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_degerler) is distinct from 'object' or
    p_degerler - array['tutar', 'alici_komisyon', 'satici_komisyon', 'danisman_payi_yuzde'] <> '{}'::jsonb then
    raise exception 'Geçersiz satış alanları.' using errcode = '22023';
  end if;
  sonraki := jsonb_populate_record(onceki, p_degerler);
  update public.satislar set tutar = sonraki.tutar, alici_komisyon = sonraki.alici_komisyon,
    satici_komisyon = sonraki.satici_komisyon, danisman_payi_yuzde = sonraki.danisman_payi_yuzde,
    tahsil_tarihi = p_tahsil_tarihi, durum = 'tamamlandi'
  where id = p_satis returning * into sonraki;
  perform public.satis_tutar_gecmisini_yaz(onceki, sonraki, neden);
  return p_satis;
end;
$$;

create table public.satis_durum_gecmisi (
  id uuid primary key default gen_random_uuid(),
  satis_id uuid not null references public.satislar(id) on delete cascade,
  broker_id uuid default auth.uid() references public.profiles(id) on delete set null,
  islem text not null check (islem in ('ertele', 'iptal')),
  eski_tarih date,
  yeni_tarih date,
  notlar text,
  created_at timestamptz not null default now()
);
alter table public.satis_durum_gecmisi enable row level security;
revoke all on public.satis_durum_gecmisi from public, anon, authenticated;
grant select on public.satis_durum_gecmisi to authenticated;
create policy broker_oku on public.satis_durum_gecmisi for select to authenticated using (public.is_broker());

alter table public.gorevler add column tahsilat_satis_id uuid references public.satislar(id) on delete cascade;
create unique index gorev_tahsilat_satis_broker_idx on public.gorevler (tahsilat_satis_id, danisman_id);
create policy tahsilat_gorevi_oku on public.gorevler as restrictive for select to authenticated
using (tahsilat_satis_id is null or public.is_broker());
create policy tahsilat_gorevi_duzenleme on public.gorevler as restrictive for update to authenticated
using (tahsilat_satis_id is null);
create policy tahsilat_gorevi_silme on public.gorevler as restrictive for delete to authenticated
using (tahsilat_satis_id is null);

create function public.satis_ertele(p_satis uuid, p_yeni_tarih date, p_not text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare kayit public.satislar := public.satis_islem_kilitle(p_satis, 'onaylandi');
begin
  if p_yeni_tarih is null or p_yeni_tarih <= kayit.beklenen_tarih or char_length(p_not) > 500 then
    raise exception 'Daha ileri bir tarih seçin. Not en fazla 500 karakter olabilir.' using errcode = '22023';
  end if;
  update public.satislar set beklenen_tarih = p_yeni_tarih where id = p_satis;
  insert into public.satis_durum_gecmisi (satis_id, islem, eski_tarih, yeni_tarih, notlar)
  values (p_satis, 'ertele', kayit.beklenen_tarih, p_yeni_tarih, nullif(btrim(p_not), ''));
  return p_satis;
end;
$$;

create function public.satis_iptal(p_satis uuid, p_gerekce text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare kayit public.satislar := public.satis_islem_kilitle(p_satis, 'onaylandi');
begin
  if p_gerekce is null or char_length(btrim(p_gerekce)) not between 3 and 500 then
    raise exception 'Gerekçe 3–500 karakter olmalıdır.' using errcode = '22023';
  end if;
  update public.satislar set durum = 'iptal' where id = p_satis;
  insert into public.satis_durum_gecmisi (satis_id, islem, eski_tarih, notlar)
  values (p_satis, 'iptal', kayit.beklenen_tarih, btrim(p_gerekce));
  return p_satis;
end;
$$;

create function public.tahsilat_gorevini_esitle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.gorevler set
    tarih = coalesce(new.beklenen_tarih, tarih),
    tamamlandi = new.durum <> 'onaylandi'
  where tahsilat_satis_id = new.id;
  return new;
end;
$$;
revoke all on function public.tahsilat_gorevini_esitle() from public, anon, authenticated;
create trigger tahsilat_gorevini_esitle after update of durum, beklenen_tarih on public.satislar
for each row execute function public.tahsilat_gorevini_esitle();

create function public.tahsilat_gorevlerini_hazirla()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_broker() then
    raise exception 'Bu işlem broker yetkisi gerektirir.' using errcode = '42501';
  end if;
  insert into public.gorevler (danisman_id, baslik, tarih, tahsilat_satis_id)
  select auth.uid(), left('Tahsilat kontrolü – ' || p.portfoy_no ||
    case when s.islem_tipi = 'satis' then ' satış · ' else ' kiralama · ' end || d.ad_soyad, 200),
    s.beklenen_tarih, s.id
  from public.satislar s
  join public.portfoyler p on p.id = s.portfoy_id
  join public.profiles d on d.id = s.danisman_id
  where s.durum = 'onaylandi' and s.beklenen_tarih <= (now() at time zone 'Europe/Istanbul')::date
    and not exists (
      select 1 from public.gorevler g where g.tahsilat_satis_id = s.id and g.danisman_id = auth.uid()
    )
  order by s.id for update of s
  on conflict (tahsilat_satis_id, danisman_id) do nothing;
end;
$$;

create function public.ofis_beklenen_islemler(p_bas date, p_bit date)
returns table (id uuid, beklenen_tarih date, islem_tipi text, portfoy_no text, danisman_adi text, danisman_id uuid)
language sql stable security definer set search_path = '' as $$
  select s.id, s.beklenen_tarih, s.islem_tipi, p.portfoy_no, d.ad_soyad, d.id
  from public.satislar s
  join public.portfoyler p on p.id = s.portfoy_id
  join public.profiles d on d.id = s.danisman_id
  where s.durum = 'onaylandi' and s.beklenen_tarih >= p_bas and s.beklenen_tarih < p_bit
    and (public.is_broker() or (public.aktif_kullanici() and s.danisman_id = auth.uid()));
$$;

drop function public.kazanc_ozeti(uuid, date, date);
create function public.kazanc_ozeti(p_danisman uuid default null, p_bas date default null, p_bit date default null)
returns table (
  ay date, satis_adedi bigint, toplam_komisyon numeric, danisman_hakedis numeric, ofis_payi numeric,
  beklenen numeric, satis_hakedis numeric, kiralama_hakedis numeric,
  beklenen_ofis_payi numeric, beklenen_adet bigint, onay_bekleyen_adet bigint
)
language sql stable security definer set search_path = '' as $$
  with yetki as (select public.is_broker() as broker),
  islemler as (
    select s.*, y.broker, case s.durum
      when 'onaylandi' then s.beklenen_tarih
      when 'tamamlandi' then (s.tamamlanma_tarihi at time zone 'Europe/Istanbul')::date
    end as gelir_tarihi
    from public.satis_komisyonlari s cross join yetki y
    where (y.broker and (p_danisman is null or s.danisman_id = p_danisman))
       or (not y.broker and public.aktif_kullanici() and s.danisman_id = auth.uid())
  )
  select date_trunc('month', s.gelir_tarihi::timestamp)::date,
    count(*) filter (where s.durum = 'tamamlandi'),
    case when s.broker then coalesce(sum(s.toplam_komisyon) filter (where s.durum = 'tamamlandi'), 0) end,
    coalesce(sum(s.danisman_hakedis) filter (where s.durum = 'tamamlandi'), 0),
    case when s.broker then coalesce(sum(s.ofis_payi) filter (where s.durum = 'tamamlandi'), 0) end,
    coalesce(sum(s.danisman_hakedis) filter (where s.durum = 'onaylandi'), 0),
    coalesce(sum(s.danisman_hakedis) filter (where s.durum = 'tamamlandi' and s.islem_tipi = 'satis'), 0),
    coalesce(sum(s.danisman_hakedis) filter (where s.durum = 'tamamlandi' and s.islem_tipi = 'kiralama'), 0),
    case when s.broker then coalesce(sum(s.ofis_payi) filter (where s.durum = 'onaylandi'), 0) end,
    count(*) filter (where s.durum = 'onaylandi'), 0::bigint
  from islemler s
  where s.gelir_tarihi is not null
    and (p_bas is null or s.gelir_tarihi >= p_bas) and (p_bit is null or s.gelir_tarihi < p_bit)
  group by 1, s.broker
  union all
  select null::date, 0::bigint, null::numeric, 0::numeric, null::numeric,
    0::numeric, 0::numeric, 0::numeric, null::numeric, 0::bigint, count(*)
  from islemler where durum = 'onay_bekliyor';
$$;

revoke all on function public.danisman_satislarim(), public.satis_tahsil_et(uuid, jsonb, date),
  public.satis_ertele(uuid, date, text), public.satis_iptal(uuid, text), public.tahsilat_gorevlerini_hazirla(),
  public.ofis_beklenen_islemler(date, date), public.kazanc_ozeti(uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.danisman_satislarim(), public.satis_tahsil_et(uuid, jsonb, date),
  public.satis_ertele(uuid, date, text), public.satis_iptal(uuid, text), public.tahsilat_gorevlerini_hazirla(),
  public.ofis_beklenen_islemler(date, date), public.kazanc_ozeti(uuid, date, date)
  to authenticated;

commit;
