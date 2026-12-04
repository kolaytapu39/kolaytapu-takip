begin;

alter table public.portfoyler
  add column if not exists sahibinden_ilan_id uuid unique
  references public.sahibinden_ilanlar(id) on delete set null;

create or replace function public.sahibinden_portfoy_senkron()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_kategori text;
  v_islem text;
  v_mahalle text;
begin
  v_kategori := case
    when new.emlak_turu ilike 'konut%' then 'konut'
    when new.emlak_turu ilike 'arsa%' and new.alt_tur ilike '%tarla%' then 'tarla'
    when new.emlak_turu ilike 'arsa%' then 'arsa'
    when new.emlak_turu ilike '%tarla%' then 'tarla'
    else 'ticari'
  end;
  v_islem := case when new.islem_turu ilike 'sat%' then 'satilik' else 'kiralik' end;
  v_mahalle := nullif(btrim(split_part(coalesce(new.adres, ''), '/', 3)), '');

  insert into public.portfoyler as p (
    baslik, kategori, islem_tipi, mahalle, adres, fiyat, m2, oda_sayisi,
    ilan_linki, sorumlu_id, durum, sahibinden_ilan_id, created_by
  ) values (
    new.baslik, v_kategori, v_islem, v_mahalle, new.adres, new.fiyat,
    coalesce(new.m2_brut, new.m2_net), new.oda_sayisi,
    case when new.ilan_no is not null then '[https://www.sahibinden.com/ilan/](https://www.sahibinden.com/ilan/)' || new.ilan_no end,
    new.danisman_id, case when new.aktif then 'aktif' else 'pasif' end, new.id, null
  )
  on conflict (sahibinden_ilan_id) do update set
    baslik = excluded.baslik,
    kategori = excluded.kategori,
    islem_tipi = excluded.islem_tipi,
    mahalle = excluded.mahalle,
    adres = excluded.adres,
    fiyat = excluded.fiyat,
    m2 = excluded.m2,
    oda_sayisi = excluded.oda_sayisi,
    ilan_linki = coalesce(excluded.ilan_linki, p.ilan_linki),
    sorumlu_id = coalesce(excluded.sorumlu_id, p.sorumlu_id),
    durum = case
      when p.durum in ('satildi', 'kiralandi', 'opsiyonlu') then p.durum
      when new.aktif then 'aktif'
      else 'pasif'
    end;
  return new;
end;
$$;

drop trigger if exists sahibinden_portfoy_senkron on public.sahibinden_ilanlar;
create trigger sahibinden_portfoy_senkron after insert or update on public.sahibinden_ilanlar
for each row execute function public.sahibinden_portfoy_senkron();

create or replace function public.profil_sahibinden_bagla()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.sahibinden_ilanlar set danisman_adi = danisman_adi
  where danisman_adi is not null
    and lower(translate(btrim(danisman_adi), 'İI', 'iı')) = lower(translate(btrim(new.ad_soyad), 'İI', 'iı'));
  return new;
end;
$$;

drop trigger if exists profil_sahibinden_bagla on public.profiles;
create trigger profil_sahibinden_bagla after insert or update of ad_soyad on public.profiles
for each row execute function public.profil_sahibinden_bagla();

revoke all on function public.sahibinden_portfoy_senkron(), public.profil_sahibinden_bagla()
from public, anon, authenticated;
update public.sahibinden_ilanlar set danisman_adi = danisman_adi;
grant select (sahibinden_ilan_id) on public.portfoyler to authenticated;

commit;
