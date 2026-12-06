begin;

create table public.gorevler (
  id uuid primary key default gen_random_uuid(),
  danisman_id uuid not null default auth.uid() references public.profiles(id),
  olusturan_id uuid default auth.uid() references public.profiles(id) on delete set null,
  baslik text not null check (char_length(btrim(baslik)) >= 1 and char_length(baslik) <= 200),
  notlar text check (char_length(notlar) <= 2000),
  tarih date not null,
  saat time,
  hatirlat_dk int not null default 0 check (hatirlat_dk in (0, 5, 15, 30, 60, 120, 1440)),
  hatirlatma_aktif boolean not null default true,
  oncelik text not null default 'normal' check (oncelik in ('normal', 'yuksek')),
  tamamlandi boolean not null default false,
  tamamlanma_zamani timestamptz,
  musteri_id uuid references public.musteriler(id) on delete set null,
  portfoy_id uuid references public.portfoyler(id) on delete set null,
  hatirlatma_gonderildi timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index gorevler_danisman_tarih_idx on public.gorevler (danisman_id, tarih);
create index gorevler_acik_tarih_saat_idx on public.gorevler (tarih, saat) where not tamamlandi;

create function public.gorev_kaydini_hazirla() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not new.tamamlandi then
    new.tamamlanma_zamani := null;
  elsif tg_op = 'INSERT' then
    new.tamamlanma_zamani := now();
  elsif not old.tamamlandi then
    new.tamamlanma_zamani := now();
  else
    new.tamamlanma_zamani := old.tamamlanma_zamani;
  end if;

  if tg_op = 'UPDATE' and
    (new.tarih, new.saat, new.hatirlat_dk, new.hatirlatma_aktif) is distinct from
    (old.tarih, old.saat, old.hatirlat_dk, old.hatirlatma_aktif) then
    new.hatirlatma_gonderildi := null;
  end if;

  -- Brokerın eklediği bağlantıyı değiştirmeden görev güncellenebilir.
  if new.musteri_id is not null and not public.is_broker()
    and (tg_op = 'INSERT' or (new.musteri_id, new.danisman_id) is distinct from (old.musteri_id, old.danisman_id))
    and not exists (
      select 1 from public.musteriler m where m.id = new.musteri_id and m.danisman_id = new.danisman_id
    ) then
    raise exception 'Müşteri görevin danışmanına ait olmalıdır.' using errcode = '23514', constraint = 'gorev_musteri_danisman';
  end if;

  return new;
end;
$$;

create trigger gorevler_hazirla before insert or update on public.gorevler
for each row execute function public.gorev_kaydini_hazirla();
create trigger gorevler_guncellendi before update on public.gorevler
for each row execute function public.kayit_guncellendi();

alter table public.gorevler enable row level security;
revoke all on public.gorevler from public, anon, authenticated;
grant select, delete on public.gorevler to authenticated;
grant insert (danisman_id, baslik, notlar, tarih, saat, hatirlat_dk, hatirlatma_aktif, oncelik, tamamlandi, musteri_id, portfoy_id)
  on public.gorevler to authenticated;
grant update (danisman_id, baslik, notlar, tarih, saat, hatirlat_dk, hatirlatma_aktif, oncelik, tamamlandi, musteri_id, portfoy_id)
  on public.gorevler to authenticated;
revoke all on function public.gorev_kaydini_hazirla() from public, anon, authenticated;

create policy gorev_oku on public.gorevler for select to authenticated
using (danisman_id = auth.uid() or public.is_broker());
create policy gorev_ekle on public.gorevler for insert to authenticated
with check (public.aktif_kullanici() and (danisman_id = auth.uid() or public.is_broker()));
create policy gorev_duzenle on public.gorevler for update to authenticated
using (danisman_id = auth.uid() or public.is_broker())
with check (public.aktif_kullanici() and (danisman_id = auth.uid() or public.is_broker()));
create policy gorev_sil on public.gorevler for delete to authenticated
using (danisman_id = auth.uid() or public.is_broker());

-- Profilin diğer alanlarını açmadan, görünür görevin gerçek atayan adını döndürür.
create function public.gorev_atayan_adi(gorev public.gorevler) returns text
language sql stable security definer set search_path = '' as $$
  select p.ad_soyad
  from public.gorevler g join public.profiles p on p.id = g.olusturan_id
  where g.id = (gorev).id and g.olusturan_id <> g.danisman_id
    and (g.danisman_id = auth.uid() or public.is_broker());
$$;
revoke all on function public.gorev_atayan_adi(public.gorevler) from public, anon, authenticated;
grant execute on function public.gorev_atayan_adi(public.gorevler) to authenticated;

commit;
