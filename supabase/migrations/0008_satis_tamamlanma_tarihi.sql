begin;

alter table public.satislar add column tamamlanma_tarihi timestamptz;

-- Eski işlemlerde tapu tarihi, yoksa son güncelleme zamanı kullanılır.
alter table public.satislar disable trigger satislar_guncellendi;
update public.satislar set tamamlanma_tarihi =
  coalesce(tapu_tarihi::timestamp at time zone 'Europe/Istanbul', updated_at)
where durum = 'tamamlandi';
alter table public.satislar enable trigger satislar_guncellendi;

create function public.satis_tamamlanma_tarihi() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.durum <> 'tamamlandi' then
    new.tamamlanma_tarihi := null;
  elsif tg_op = 'UPDATE' and old.durum = 'tamamlandi' then
    new.tamamlanma_tarihi := old.tamamlanma_tarihi;
  else
    new.tamamlanma_tarihi := now();
  end if;
  return new;
end;
$$;

revoke all on function public.satis_tamamlanma_tarihi() from public, anon, authenticated;

create trigger satis_tamamlanma_tarihi before insert or update on public.satislar
for each row execute function public.satis_tamamlanma_tarihi();

create index satis_tamamlanma_tarihi_idx on public.satislar (tamamlanma_tarihi)
where tamamlanma_tarihi is not null;

create or replace view public.satis_komisyonlari with (security_invoker = true) as
select id, portfoy_id, musteri_id, danisman_id, islem_tipi, tutar, alici_komisyon,
  satici_komisyon, danisman_payi_yuzde, kapora_tarihi, tapu_tarihi, durum, notlar,
  created_at, updated_at, created_by,
  alici_komisyon + satici_komisyon as toplam_komisyon,
  (alici_komisyon + satici_komisyon) * danisman_payi_yuzde / 100 as danisman_hakedis,
  (alici_komisyon + satici_komisyon) * (100 - danisman_payi_yuzde) / 100 as ofis_payi,
  tamamlanma_tarihi
from public.satislar;

commit;
