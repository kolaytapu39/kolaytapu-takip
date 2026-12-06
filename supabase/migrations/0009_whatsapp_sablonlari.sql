begin;

create table public.whatsapp_sablonlari (
  id uuid primary key default gen_random_uuid(),
  baslik text not null check (btrim(baslik) <> ''),
  metin text not null check (btrim(metin) <> ''),
  sira integer not null default 0,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles(id) on delete set null
);

alter table public.whatsapp_sablonlari enable row level security;
revoke all on public.whatsapp_sablonlari from public, anon, authenticated;
grant select, insert, update, delete on public.whatsapp_sablonlari to authenticated;

create policy sablon_oku on public.whatsapp_sablonlari
for select to authenticated using (public.aktif_kullanici());
create policy sablon_ekle on public.whatsapp_sablonlari
for insert to authenticated with check (public.is_broker());
create policy sablon_duzenle on public.whatsapp_sablonlari
for update to authenticated using (public.is_broker()) with check (public.is_broker());
create policy sablon_sil on public.whatsapp_sablonlari
for delete to authenticated using (public.is_broker());

create trigger whatsapp_sablonlari_guncellendi before update on public.whatsapp_sablonlari
for each row execute function public.kayit_guncellendi();

insert into public.whatsapp_sablonlari (baslik, metin, sira) values
  ('Gösterim sonrası', 'Merhaba {musteri}, bugün gezdiğimiz {portfoy} hakkında düşünceleriniz nedir? Sorunuz olursa buradayım. {danisman} - Kolay Tapu', 1),
  ('Fiyat güncellemesi', 'Merhaba {musteri}, ilgilendiğiniz {portfoy} için fiyat güncellemesi var, konuşmak ister misiniz? {danisman} - Kolay Tapu', 2),
  ('Yeni portföy', 'Merhaba {musteri}, aradığınız kriterlere uygun yeni bir portföyümüz var. Görmek ister misiniz? {danisman} - Kolay Tapu', 3),
  ('Genel takip', 'Merhaba {musteri}, ev arayışınız nasıl gidiyor? Size yardımcı olabileceğim bir şey var mı? {danisman} - Kolay Tapu', 4);

-- Müşteri el değiştirse de son gösterimi bul. Yetkiyi gerçek müşteri satırından denetle.
create function public.son_gosterilen_portfoy(musteri public.musteriler) returns text
language sql stable security definer set search_path = '' as $$
  select p.baslik
  from public.musteriler m
  join public.gosterimler g on g.musteri_id = m.id
  left join public.portfoyler p on p.id = g.portfoy_id
  where m.id = (musteri).id and public.aktif_kullanici()
    and (m.danisman_id = auth.uid() or public.is_broker())
  order by g.tarih desc, g.id
  limit 1;
$$;

revoke all on function public.son_gosterilen_portfoy(public.musteriler) from public, anon, authenticated;
grant execute on function public.son_gosterilen_portfoy(public.musteriler) to authenticated;

commit;
