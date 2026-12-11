#!/usr/bin/env bash
set -euo pipefail

# Yalnız supabase/config.toml ile tanımlanan yerel test veritabanında çalışır.
supabase db reset --local --version 0020
run_sql() {
  docker exec -i supabase_db_kolaytapu-takip psql -U postgres -d postgres -v ON_ERROR_STOP=1
}

run_sql <<'SQL'
insert into public.portfoyler (id, baslik, kategori, islem_tipi)
values ('00000000-0000-4000-8000-000000000101', 'Migration testi', 'konut', 'satilik');

insert into public.satislar (
  portfoy_id, musteri_id, danisman_id, islem_tipi, tutar, durum,
  alici_komisyon, satici_komisyon, danisman_payi_yuzde, kapora_tarihi, tapu_tarihi, notlar
)
select '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000011',
  '00000000-0000-4000-8000-000000000002', 'satis', 450000, durum,
  9000, 6000, 40, date '2025-11-25', tarih, 'Migration testi'
from (values ('kapora', null::date), ('tapu_bekleniyor', date '2025-12-02'),
  ('tamamlandi', date '2025-11-30'), ('iptal', null::date)) legacy(durum, tarih);

create table public.test_adim10_satislar as
select * from public.satislar where portfoy_id = '00000000-0000-4000-8000-000000000101';
SQL

supabase migration up --local

run_sql <<'SQL'
do $$
begin
  if exists (
    select 1 from public.test_adim10_satislar legacy
    left join public.satislar current on current.id = legacy.id
    where current.id is null
      or (to_jsonb(legacy) - 'durum') is distinct from
        (to_jsonb(current) - array['durum', 'beklenen_tarih', 'onaylandi_at', 'onaylayan_id', 'tahsil_tarihi'])
      or current.durum is distinct from case
        when legacy.durum in ('kapora', 'tapu_bekleniyor') then 'onay_bekliyor'
        else legacy.durum end
      or current.beklenen_tarih is distinct from case
        when legacy.durum in ('kapora', 'tapu_bekleniyor') then legacy.tapu_tarihi end
  ) then
    raise exception '0021 geçişi mevcut satış verilerini korumadı.';
  end if;
end;
$$;

drop table public.test_adim10_satislar;
delete from public.portfoyler where id = '00000000-0000-4000-8000-000000000101';
SQL
