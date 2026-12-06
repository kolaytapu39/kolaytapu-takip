create table public.gider_kalemleri (
  id uuid primary key default gen_random_uuid(),
  ad text not null check (length(ad) between 1 and 120 and btrim(ad) <> ''),
  kategori text not null check (kategori in ('kira','ilan_platformu','faturalar','personel','reklam_tabela','vergi_muhasebe','arac_ulasim','diger')),
  tutar numeric not null check (tutar >= 0 and tutar < 'Infinity'::numeric),
  degisken_tutar boolean not null default false,
  odeme_gunu integer not null check (odeme_gunu between 1 and 31),
  baslangic_ayi date not null check (isfinite(baslangic_ayi) and extract(day from baslangic_ayi) = 1),
  bitis_ayi date check (isfinite(bitis_ayi) and extract(day from bitis_ayi) = 1 and bitis_ayi >= baslangic_ayi),
  aktif boolean not null default true,
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) default auth.uid()
);

create table public.giderler (
  id uuid primary key default gen_random_uuid(),
  ay date not null check (isfinite(ay) and extract(day from ay) = 1),
  tarih date not null check (date_trunc('month', tarih::timestamp)::date = ay),
  ad text not null check (length(ad) between 1 and 120 and btrim(ad) <> ''),
  kategori text not null check (kategori in ('kira','ilan_platformu','faturalar','personel','reklam_tabela','vergi_muhasebe','arac_ulasim','diger')),
  tutar numeric not null check (tutar >= 0 and tutar < 'Infinity'::numeric),
  tahmini boolean not null default false,
  odendi boolean not null default false,
  odeme_tarihi date,
  kalem_id uuid references public.gider_kalemleri on delete set null,
  notlar text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) default auth.uid()
);

create unique index giderler_kalem_ay on public.giderler (kalem_id, ay) where kalem_id is not null;
create index giderler_ay_tarih on public.giderler (ay, tarih, id);

create trigger giderler_guncellendi before update on public.giderler
for each row execute function public.kayit_guncellendi();
create trigger gider_kalemleri_guncellendi before update on public.gider_kalemleri
for each row execute function public.kayit_guncellendi();

alter table public.giderler enable row level security;
alter table public.gider_kalemleri enable row level security;
revoke all on public.giderler, public.gider_kalemleri from public, anon, authenticated;
grant select, insert, update, delete on public.giderler, public.gider_kalemleri to authenticated;
create policy giderler_broker on public.giderler for all to authenticated
using ((select public.is_broker())) with check ((select public.is_broker()));
create policy gider_kalemleri_broker on public.gider_kalemleri for all to authenticated
using ((select public.is_broker())) with check ((select public.is_broker()));

create function public.ay_giderlerini_hazirla(p_ay date) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_ay date := date_trunc('month', p_ay::timestamp)::date;
  v_son_gun date := (v_ay + interval '1 month' - interval '1 day')::date;
  v_kalem public.gider_kalemleri;
begin
  if not public.is_broker() then
    raise insufficient_privilege using message = 'Yalnız broker erişebilir.';
  end if;
  if v_ay is null or not isfinite(v_ay) then
    raise invalid_parameter_value using message = 'Geçerli bir ay seçin.';
  end if;

  -- Şablon güncellemeleriyle aynı satır kilidini kullan.
  for v_kalem in
    select * from public.gider_kalemleri
    where aktif and baslangic_ayi <= v_ay and (bitis_ayi is null or bitis_ayi >= v_ay)
    order by id for update
  loop
    insert into public.giderler (ay, tarih, ad, kategori, tutar, tahmini, kalem_id, notlar)
    values (
      v_ay, least(v_ay + (v_kalem.odeme_gunu - 1), v_son_gun), v_kalem.ad, v_kalem.kategori,
      case when v_kalem.degisken_tutar then coalesce((
        select g.tutar from public.giderler g
        where g.kalem_id = v_kalem.id and g.ay < v_ay
        order by g.ay desc limit 1
      ), v_kalem.tutar) else v_kalem.tutar end,
      v_kalem.degisken_tutar, v_kalem.id, v_kalem.notlar
    )
    on conflict (kalem_id, ay) where kalem_id is not null do nothing;
  end loop;
end;
$$;

create function public.gider_kalemini_guncelle(p_kalem uuid, p_degerler jsonb, p_bu_aydan date) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_kalem public.gider_kalemleri;
  v_ay date := date_trunc('month', p_bu_aydan::timestamp)::date;
begin
  if not public.is_broker() then
    raise insufficient_privilege using message = 'Yalnız broker erişebilir.';
  end if;
  if v_ay is null or not isfinite(v_ay) then
    raise invalid_parameter_value using message = 'Geçerli bir ay seçin.';
  end if;

  update public.gider_kalemleri
  set ad = coalesce(p_degerler->>'ad', ad),
      kategori = coalesce(p_degerler->>'kategori', kategori),
      tutar = coalesce((p_degerler->>'tutar')::numeric, tutar),
      bitis_ayi = case when p_degerler ? 'bitis_ayi' then (p_degerler->>'bitis_ayi')::date else bitis_ayi end
  where id = p_kalem
  returning * into strict v_kalem;

  if p_degerler ? 'bitis_ayi' and v_kalem.bitis_ayi is not null then
    delete from public.giderler
    where kalem_id = p_kalem and ay >= v_ay and ay > v_kalem.bitis_ayi and not odendi;
  end if;

  if p_degerler ?| array['ad', 'kategori', 'tutar'] then
    update public.giderler
    set ad = coalesce(p_degerler->>'ad', ad),
        kategori = coalesce(p_degerler->>'kategori', kategori),
        tahmini = case when p_degerler->>'tutar' is not null and tutar <> v_kalem.tutar
          then v_kalem.degisken_tutar else tahmini end,
        tutar = coalesce((p_degerler->>'tutar')::numeric, tutar)
    where kalem_id = p_kalem and ay >= v_ay and not odendi;
  end if;
end;
$$;

-- Şablon ve ilk ay kaydı tek işlemde oluşturulur. İleriye uygulama da tek işlemde kaydedilir.
create function public.gider_kaydet(
  p_gider uuid, p_degerler jsonb, p_kalem jsonb default null, p_ileri boolean default false
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  v_yeni public.giderler := jsonb_populate_record(null::public.giderler, p_degerler);
  v_tarih date := v_yeni.tarih;
  v_ay date := date_trunc('month', v_tarih::timestamp)::date;
  v_kalem uuid;
begin
  if not public.is_broker() then
    raise insufficient_privilege using message = 'Yalnız broker erişebilir.';
  end if;

  if p_gider is null then
    if p_kalem is not null then
      insert into public.gider_kalemleri (ad, kategori, tutar, degisken_tutar, odeme_gunu, baslangic_ayi, bitis_ayi, notlar)
      values (v_yeni.ad, v_yeni.kategori, v_yeni.tutar, (p_kalem->>'degisken_tutar')::boolean,
        (p_kalem->>'odeme_gunu')::integer, v_ay, (p_kalem->>'bitis_ayi')::date, v_yeni.notlar)
      returning id into v_kalem;
    end if;
    insert into public.giderler (ay, tarih, ad, kategori, tutar, kalem_id, notlar)
    values (v_ay, v_tarih, v_yeni.ad, v_yeni.kategori, v_yeni.tutar, v_kalem, v_yeni.notlar);
  else
    if p_ileri then
      select kalem_id into strict v_kalem from public.giderler where id = p_gider and ay = v_ay;
      if v_kalem is null then
        raise invalid_parameter_value using message = 'Düzenli ödeme bulunamadı.';
      end if;
      perform public.gider_kalemini_guncelle(v_kalem,
        jsonb_build_object('ad', v_yeni.ad, 'kategori', v_yeni.kategori, 'tutar', v_yeni.tutar),
        (v_ay + interval '1 month')::date);
    end if;

    update public.giderler
    set ay = v_ay, tarih = v_tarih, ad = v_yeni.ad, kategori = v_yeni.kategori,
        tahmini = tahmini and tutar = v_yeni.tutar, tutar = v_yeni.tutar, notlar = v_yeni.notlar
    where id = p_gider and (kalem_id is null or ay = v_ay);
    if not found then
      raise invalid_parameter_value using message = 'Gider bulunamadı veya düzenli ödemenin ayı değiştirilemez.';
    end if;
  end if;
end;
$$;

revoke all on function public.ay_giderlerini_hazirla(date),
  public.gider_kalemini_guncelle(uuid, jsonb, date), public.gider_kaydet(uuid, jsonb, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.ay_giderlerini_hazirla(date),
  public.gider_kalemini_guncelle(uuid, jsonb, date), public.gider_kaydet(uuid, jsonb, jsonb, boolean)
  to authenticated;
