begin;

alter table public.gosterimler
  add column ziyaret_id uuid,
  add column ziyaret_sirasi smallint,
  add unique (ziyaret_id, ziyaret_sirasi),
  add check (
    (ziyaret_id is null and ziyaret_sirasi is null)
    or (ziyaret_id is not null and ziyaret_sirasi is not null and ziyaret_sirasi between 1 and 10)
  );

create or replace function public.gosterim_donus_gorevi() returns trigger
language plpgsql set search_path = '' as $$
declare
  musteri_adi text;
  ev_sayisi integer;
  baslik_eki text := ' – gösterim dönüşü';
begin
  select ad_soyad into strict musteri_adi from public.musteriler where id = new.musteri_id;
  if new.ziyaret_id is not null then
    -- AFTER INSERT runs once all rows from the RPC's INSERT are visible.
    select count(*) into ev_sayisi from public.gosterimler where ziyaret_id = new.ziyaret_id;
    baslik_eki := baslik_eki || ' (' || ev_sayisi || ' ev)';
  end if;
  insert into public.gorevler (baslik, tarih, danisman_id, musteri_id, portfoy_id, hatirlatma_aktif)
  values (left(musteri_adi, 200 - char_length(baslik_eki)) || baslik_eki, new.takip_tarihi,
    new.danisman_id, new.musteri_id, new.portfoy_id, true);
  return new;
end;
$$;

create function public.gosterimleri_kaydet(
  p_musteri uuid, p_tarih timestamptz, p_takip_tarihi date, p_notlar text, p_evler jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  ilk_id uuid := gen_random_uuid();
begin
  if jsonb_typeof(p_evler) is distinct from 'array' then
    raise exception using errcode = '22023', message = 'Evler bir dizi olarak gönderilmeli.';
  end if;
  if jsonb_array_length(p_evler) not between 1 and 10 then
    raise exception using errcode = '22023', message = 'Bir ziyarette 1–10 ev kaydedilebilir.';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_evler) as ev
    where ev->>'portfoy_id' is not null
    group by (ev->>'portfoy_id')::uuid
    having count(*) > 1
  ) then
    raise exception using errcode = '22023', message = 'Aynı portföy bir kez eklenebilir.';
  end if;

  insert into public.gosterimler (
    id, ziyaret_id, ziyaret_sirasi, musteri_id, tarih, takip_tarihi, notlar,
    portfoy_id, disaridan_adres, ilgi, sonuc, teklif_tutari
  )
  select case when sira = 1 then ilk_id else gen_random_uuid() end,
    ilk_id, sira::smallint, p_musteri, p_tarih,
    case when sira = 1 then p_takip_tarihi end, p_notlar,
    (ev->>'portfoy_id')::uuid, nullif(btrim(ev->>'disaridan_adres'), ''),
    (ev->>'ilgi')::smallint, ev->>'sonuc', (ev->>'teklif_tutari')::numeric
  from jsonb_array_elements(p_evler) with ordinality as evler(ev, sira);

  return ilk_id;
end;
$$;

revoke all on function public.gosterimleri_kaydet(uuid, timestamptz, date, text, jsonb) from public, anon;
grant execute on function public.gosterimleri_kaydet(uuid, timestamptz, date, text, jsonb) to authenticated;

commit;
