begin;

-- Kimlik doğrulama rolü ortaktır. View security_invoker olduğu için tablonun
-- broker politikası hem tabloyu hem de komisyon view'ını korur.
drop policy danisman_oku on public.satislar;
drop policy danisman_ekle on public.satislar;
drop policy danisman_duzenle on public.satislar;
alter policy satis_duzeltmesi_oku on public.satis_duzeltmeleri using (public.is_broker());

revoke select on public.profiles from authenticated;
grant select (id, ad_soyad, email, telefon, rol, aktif, created_at, updated_at, created_by) on public.profiles to authenticated;

create function public.broker_varsayilan_payi()
returns numeric language sql stable security definer set search_path = '' as $$
  select p.varsayilan_danisman_payi_yuzde from public.profiles p
  where p.id = auth.uid() and public.is_broker();
$$;

create function public.danisman_satislarim()
returns table (
  id uuid, portfoy_id uuid, portfoy_baslik text, kapak_yolu text, musteri_id uuid, musteri_adi text,
  islem_tipi text, tutar numeric, durum text, kapora_tarihi date, tapu_tarihi date,
  tamamlanma_tarihi timestamptz, created_at timestamptz, danisman_hakedis numeric, notlar text, duzeltildi boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.portfoy_id, p.baslik, i.kapak_yolu, m.id, m.ad_soyad, s.islem_tipi, s.tutar, s.durum,
    s.kapora_tarihi, s.tapu_tarihi, s.tamamlanma_tarihi, s.created_at,
    case when s.durum = 'tamamlandi' then s.danisman_hakedis end, s.notlar,
    exists (select 1 from public.satis_duzeltmeleri d where d.satis_id = s.id)
  from public.satis_komisyonlari s
  join public.portfoyler p on p.id = s.portfoy_id
  left join public.sahibinden_ilanlar i on i.id = p.sahibinden_ilan_id
  left join public.musteriler m on m.id = s.musteri_id and m.danisman_id = auth.uid()
  where s.danisman_id = auth.uid() and public.aktif_kullanici();
$$;

create function public.danisman_satis_kaydet(p_satis uuid, p_degerler jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  kayit public.satislar;
  satis_id uuid;
  izinli_alanlar text[] := array['portfoy_id', 'musteri_id', 'islem_tipi', 'tutar', 'durum', 'kapora_tarihi', 'tapu_tarihi', 'notlar'];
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
  if kayit.durum is null or kayit.durum not in ('kapora', 'tapu_bekleniyor', 'iptal') or
     not exists (select 1 from public.musteriler m where m.id = kayit.musteri_id and m.danisman_id = auth.uid()) then
    raise exception 'İşlem durumu veya müşteri uygun değil.' using errcode = '42501';
  end if;
  if p_satis is null then
    insert into public.satislar (
      portfoy_id, musteri_id, islem_tipi, tutar, durum, kapora_tarihi, tapu_tarihi, notlar,
      alici_komisyon, satici_komisyon, danisman_payi_yuzde
    )
    select kayit.portfoy_id, kayit.musteri_id, kayit.islem_tipi, kayit.tutar, kayit.durum,
      kayit.kapora_tarihi, kayit.tapu_tarihi, kayit.notlar, coalesce(kayit.alici_komisyon, 0),
      coalesce(kayit.satici_komisyon, 0), coalesce(p.varsayilan_danisman_payi_yuzde, 0)
    from public.profiles p where p.id = auth.uid()
    returning id into satis_id;
  else
    update public.satislar s set
      portfoy_id = kayit.portfoy_id, musteri_id = kayit.musteri_id, islem_tipi = kayit.islem_tipi,
      tutar = kayit.tutar, durum = kayit.durum, kapora_tarihi = kayit.kapora_tarihi,
      tapu_tarihi = kayit.tapu_tarihi, notlar = kayit.notlar
    where s.id = p_satis and s.danisman_id = auth.uid() and s.durum <> 'tamamlandi'
      and exists (select 1 from public.musteriler m where m.id = s.musteri_id and m.danisman_id = auth.uid())
    returning s.id into satis_id;
  end if;
  if satis_id is null then
    raise exception 'İşlem düzenlenemedi.' using errcode = '42501';
  end if;
  return satis_id;
end;
$$;

-- Her düzeltme için hakediş tutarlarını işlem anında kaydet.
create table public.satis_hakedis_duzeltmeleri (
  id uuid primary key default gen_random_uuid(),
  satis_id uuid not null references public.satislar(id) on delete cascade,
  created_at timestamptz not null,
  eski_deger numeric not null,
  yeni_deger numeric not null,
  gerekce text not null
);
create index satis_hakedis_duzeltmeleri_satis_idx on public.satis_hakedis_duzeltmeleri (satis_id, created_at);
alter table public.satis_hakedis_duzeltmeleri enable row level security;
revoke all on public.satis_hakedis_duzeltmeleri from public, anon, authenticated;

-- Eski geçmişte değişmeyen bir alanı sonraki düzeltmenin eski değerinden
-- veya o alan bir daha düzeltilmediyse mevcut işlemden al.
with gecmis as (
  select distinct satis_id, created_at, gerekce from public.satis_duzeltmeleri
), degerler as (
  select g.satis_id, g.created_at, g.gerekce, a.alan,
    coalesce(d.eski_deger, a.mevcut) as eski,
    case when d.created_at = g.created_at and d.gerekce = g.gerekce then d.yeni_deger
      else coalesce(d.eski_deger, a.mevcut) end as yeni
  from gecmis g join public.satislar s on s.id = g.satis_id
  cross join lateral (values
    ('alici_komisyon', s.alici_komisyon), ('satici_komisyon', s.satici_komisyon),
    ('danisman_payi_yuzde', s.danisman_payi_yuzde)
  ) a(alan, mevcut)
  left join lateral (
    select d.created_at, d.gerekce, d.eski_deger, d.yeni_deger
    from public.satis_duzeltmeleri d
    where d.satis_id = g.satis_id and d.alan = a.alan
      and (d.created_at > g.created_at or (d.created_at = g.created_at and d.gerekce = g.gerekce))
    order by d.created_at, d.id limit 1
  ) d on true
)
insert into public.satis_hakedis_duzeltmeleri (satis_id, created_at, gerekce, eski_deger, yeni_deger)
select satis_id, created_at, gerekce,
  sum(eski) filter (where alan <> 'danisman_payi_yuzde') * max(eski) filter (where alan = 'danisman_payi_yuzde') / 100,
  sum(yeni) filter (where alan <> 'danisman_payi_yuzde') * max(yeni) filter (where alan = 'danisman_payi_yuzde') / 100
from degerler group by satis_id, created_at, gerekce;

create function public.satis_duzeltme_gecmisim(p_satis uuid)
returns table (id uuid, created_at timestamptz, alan text, eski_deger numeric, yeni_deger numeric, gerekce text)
language sql stable security definer set search_path = '' as $$
  select d.id, d.created_at, 'danisman_hakedis'::text, d.eski_deger, d.yeni_deger, d.gerekce
  from public.satis_hakedis_duzeltmeleri d join public.satislar s on s.id = d.satis_id
  where d.satis_id = p_satis and s.danisman_id = auth.uid() and public.aktif_kullanici()
  union all
  select d.id, d.created_at, d.alan, d.eski_deger, d.yeni_deger, d.gerekce
  from public.satis_duzeltmeleri d join public.satislar s on s.id = d.satis_id
  where d.satis_id = p_satis and d.alan = 'tutar' and s.danisman_id = auth.uid() and public.aktif_kullanici();
$$;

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
  if (p_duzelt and onceki.durum <> 'tamamlandi') or
     (not p_duzelt and onceki.durum not in ('kapora', 'tapu_bekleniyor')) then
    raise exception 'Satış durumu bu işleme uygun değil.' using errcode = '22023';
  end if;

  sonraki := jsonb_populate_record(onceki, p_degerler);
  if p_duzelt then
    update public.satislar set
      tutar = sonraki.tutar, alici_komisyon = sonraki.alici_komisyon,
      satici_komisyon = sonraki.satici_komisyon, danisman_payi_yuzde = sonraki.danisman_payi_yuzde,
      tapu_tarihi = sonraki.tapu_tarihi, notlar = sonraki.notlar
    where id = p_satis returning * into sonraki;
    insert into public.satis_duzeltmeleri (satis_id, alan, eski_deger, yeni_deger, gerekce)
    select p_satis, alan, eski, yeni, neden
    from (values
      ('tutar', onceki.tutar, sonraki.tutar),
      ('alici_komisyon', onceki.alici_komisyon, sonraki.alici_komisyon),
      ('satici_komisyon', onceki.satici_komisyon, sonraki.satici_komisyon),
      ('danisman_payi_yuzde', onceki.danisman_payi_yuzde, sonraki.danisman_payi_yuzde)
    ) degisim(alan, eski, yeni)
    where eski is distinct from yeni;
    if found then
      insert into public.satis_hakedis_duzeltmeleri (satis_id, created_at, eski_deger, yeni_deger, gerekce)
      values (p_satis, clock_timestamp(),
        (onceki.alici_komisyon + onceki.satici_komisyon) * onceki.danisman_payi_yuzde / 100,
        (sonraki.alici_komisyon + sonraki.satici_komisyon) * sonraki.danisman_payi_yuzde / 100, neden);
    end if;
  else
    update public.satislar set
      tutar = sonraki.tutar, alici_komisyon = sonraki.alici_komisyon,
      satici_komisyon = sonraki.satici_komisyon, danisman_payi_yuzde = sonraki.danisman_payi_yuzde,
      tapu_tarihi = sonraki.tapu_tarihi, notlar = sonraki.notlar, durum = 'tamamlandi'
    where id = p_satis;
  end if;
  return p_satis;
end;
$$;

drop function public.kazanc_ozeti(uuid, date, date);
create function public.kazanc_ozeti(p_danisman uuid default null, p_bas date default null, p_bit date default null)
returns table (
  ay date, satis_adedi bigint, toplam_komisyon numeric, danisman_hakedis numeric, ofis_payi numeric,
  beklenen numeric, satis_hakedis numeric, kiralama_hakedis numeric
)
language sql stable security definer set search_path = '' as $$
  with yetki as (select public.is_broker() as broker),
  islemler as (
    select s.*, y.broker from public.satis_komisyonlari s cross join yetki y
    where (y.broker and (p_danisman is null or s.danisman_id = p_danisman))
       or (not y.broker and public.aktif_kullanici() and s.danisman_id = auth.uid())
  )
  select date_trunc('month', s.tamamlanma_tarihi at time zone 'Europe/Istanbul')::date,
    count(*), sum(s.toplam_komisyon) filter (where s.broker), sum(s.danisman_hakedis),
    sum(s.ofis_payi) filter (where s.broker), 0::numeric,
    coalesce(sum(s.danisman_hakedis) filter (where s.islem_tipi = 'satis'), 0),
    coalesce(sum(s.danisman_hakedis) filter (where s.islem_tipi = 'kiralama'), 0)
  from islemler s
  where s.durum = 'tamamlandi'
    and (p_bas is null or s.tamamlanma_tarihi >= (p_bas::timestamp at time zone 'Europe/Istanbul'))
    and (p_bit is null or s.tamamlanma_tarihi < (p_bit::timestamp at time zone 'Europe/Istanbul'))
  group by 1
  union all
  select null::date, 0::bigint, case when public.is_broker() then 0::numeric end,
    0::numeric, case when public.is_broker() then 0::numeric end,
    coalesce(sum(s.danisman_hakedis) filter (where s.broker), 0), 0::numeric, 0::numeric
  from islemler s where s.durum in ('kapora', 'tapu_bekleniyor');
$$;

revoke all on function public.broker_varsayilan_payi(), public.danisman_satislarim(),
  public.danisman_satis_kaydet(uuid, jsonb), public.satis_duzeltme_gecmisim(uuid), public.kazanc_ozeti(uuid, date, date)
  from public, anon, authenticated;
grant execute on function public.broker_varsayilan_payi(), public.danisman_satislarim(),
  public.danisman_satis_kaydet(uuid, jsonb), public.satis_duzeltme_gecmisim(uuid), public.kazanc_ozeti(uuid, date, date)
  to authenticated;

commit;
