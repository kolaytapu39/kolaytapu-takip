begin;

alter table public.profiles add column varsayilan_danisman_payi_yuzde numeric
  check (varsayilan_danisman_payi_yuzde between 0 and 100);

alter policy danisman_ekle on public.satislar with check (
  public.aktif_kullanici() and danisman_id = auth.uid() and created_by = auth.uid()
  and durum in ('kapora', 'tapu_bekleniyor', 'iptal')
  and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid())
);
alter policy danisman_duzenle on public.satislar with check (
  public.aktif_kullanici() and danisman_id = auth.uid()
  and durum in ('kapora', 'tapu_bekleniyor', 'iptal')
  and exists (select 1 from public.musteriler m where m.id = musteri_id and m.danisman_id = auth.uid())
);

create table public.satis_duzeltmeleri (
  id uuid primary key default gen_random_uuid(),
  satis_id uuid not null references public.satislar(id) on delete cascade,
  created_at timestamptz not null default now(),
  duzelten_id uuid default auth.uid() references public.profiles(id) on delete set null,
  alan text not null check (alan in ('tutar', 'alici_komisyon', 'satici_komisyon', 'danisman_payi_yuzde')),
  eski_deger numeric not null,
  yeni_deger numeric not null,
  gerekce text not null check (char_length(gerekce) between 3 and 500)
);
create index satis_duzeltmeleri_satis_idx on public.satis_duzeltmeleri (satis_id);
alter table public.satis_duzeltmeleri enable row level security;
revoke all on public.satis_duzeltmeleri from public, anon, authenticated;
grant select on public.satis_duzeltmeleri to authenticated;
create policy satis_duzeltmesi_oku on public.satis_duzeltmeleri for select to authenticated using (
  public.is_broker() or exists (
    select 1 from public.satislar s where s.id = satis_id and s.danisman_id = auth.uid()
  )
);

create function public.satis_onay_yetkisi() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- İstemci yazımları authenticated rolüyle, düzeltme RPC'si kendi sahibiyle çalışır.
  if current_user = 'authenticated' then
    if not public.is_broker() then
      if new.durum = 'tamamlandi' then
        raise exception 'Satışı yalnız broker tamamlayabilir.' using errcode = '42501';
      end if;
      if tg_op = 'INSERT' then
        new.danisman_payi_yuzde := coalesce((
          select p.varsayilan_danisman_payi_yuzde from public.profiles p where p.id = auth.uid()
        ), 0);
      elsif new.danisman_payi_yuzde is distinct from old.danisman_payi_yuzde then
        raise exception 'Danışman payını yalnız broker değiştirebilir.' using errcode = '42501';
      end if;
    end if;
    if tg_op = 'UPDATE' and old.durum = 'tamamlandi' and (
      new.durum is distinct from old.durum or
      (new.tutar, new.alici_komisyon, new.satici_komisyon, new.danisman_payi_yuzde)
        is distinct from (old.tutar, old.alici_komisyon, old.satici_komisyon, old.danisman_payi_yuzde)
    ) then
      raise exception 'Tamamlanan satış için düzeltme işlemini kullanın.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.satis_onay_yetkisi() from public, anon, authenticated;
create trigger satis_onay_yetkisi before insert or update on public.satislar
for each row execute function public.satis_onay_yetkisi();

-- Ortak yazma yolu satırı kilitler ve audit ile değişikliği aynı işlemde kaydeder.
create function public.satis_onay_yaz(p_satis uuid, p_degerler jsonb, p_duzelt boolean, p_gerekce text)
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
revoke all on function public.satis_onay_yaz(uuid, jsonb, boolean, text) from public, anon, authenticated;

create function public.satis_onayla(p_satis uuid, p_degerler jsonb)
returns uuid language sql security definer set search_path = '' as $$
  select public.satis_onay_yaz(p_satis, p_degerler, false, null);
$$;
create function public.satis_duzelt(p_satis uuid, p_degerler jsonb, p_gerekce text)
returns uuid language sql security definer set search_path = '' as $$
  select public.satis_onay_yaz(p_satis, p_degerler, true, p_gerekce);
$$;
revoke all on function public.satis_onayla(uuid, jsonb), public.satis_duzelt(uuid, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.satis_onayla(uuid, jsonb), public.satis_duzelt(uuid, jsonb, text) to authenticated;

-- PostgreSQL tüm sonraki parametrelerin de varsayılanı olmasını gerektirir.
-- p_bit hariç tutulur. Ayı olmayan satır bekleyen satışların dönemden bağımsız özetidir.
create function public.kazanc_ozeti(p_danisman uuid default null, p_bas date default null, p_bit date default null)
returns table (ay date, satis_adedi bigint, toplam_komisyon numeric, danisman_hakedis numeric, ofis_payi numeric, beklenen numeric)
language sql stable security invoker set search_path = '' as $$
  with yetki as (select public.is_broker() as broker),
  satislar as (
    select s.* from public.satis_komisyonlari s cross join yetki y
    where (y.broker and (p_danisman is null or s.danisman_id = p_danisman))
       or (not y.broker and s.danisman_id = auth.uid())
  )
  select date_trunc('month', s.tamamlanma_tarihi at time zone 'Europe/Istanbul')::date,
    count(*), sum(s.toplam_komisyon), sum(s.danisman_hakedis), sum(s.ofis_payi), 0::numeric
  from satislar s
  where s.durum = 'tamamlandi'
    and (p_bas is null or s.tamamlanma_tarihi >= (p_bas::timestamp at time zone 'Europe/Istanbul'))
    and (p_bit is null or s.tamamlanma_tarihi < (p_bit::timestamp at time zone 'Europe/Istanbul'))
  group by 1
  union all
  select null::date, 0::bigint, 0::numeric, 0::numeric, 0::numeric, coalesce(sum(s.danisman_hakedis), 0)
  from satislar s where s.durum in ('kapora', 'tapu_bekleniyor');
$$;
revoke all on function public.kazanc_ozeti(uuid, date, date) from public, anon, authenticated;
grant execute on function public.kazanc_ozeti(uuid, date, date) to authenticated;

commit;
