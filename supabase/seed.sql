-- Yalnız yerel Supabase test ortamı için.
with accounts(id, email, password_changed) as (
  values
    ('00000000-0000-4000-8000-000000000001'::uuid, 'broker@example.test', true),
    ('00000000-0000-4000-8000-000000000002'::uuid, 'danisman-a@example.test', false),
    ('00000000-0000-4000-8000-000000000003'::uuid, 'danisman-b@example.test', true)
), users as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token,
    recovery_token, email_change_token_new, email_change)
  select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email,
    extensions.crypt('Yerel-Test-2026!', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('sifre_degisti', password_changed),
    now(), now(), '', '', '', ''
  from accounts returning id, email
)
insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at)
select gen_random_uuid(), id, id::text, jsonb_build_object('sub', id::text, 'email', email),
  'email', now(), now()
from users;

update public.profiles set rol = 'broker', ad_soyad = 'Test Broker' where email = 'broker@example.test';
update public.profiles set ad_soyad = 'Danışman A' where email = 'danisman-a@example.test';
update public.profiles set ad_soyad = 'Danışman B' where email = 'danisman-b@example.test';

insert into public.musteriler (id, ad_soyad, telefon, aradigi, islem_tipi, danisman_id, sonraki_takip, notlar)
values ('00000000-0000-4000-8000-000000000011', 'Aranacak Müşteri', '5550000011', 'konut', 'satin_alma',
        '00000000-0000-4000-8000-000000000002', (now() at time zone 'Europe/Istanbul')::date, null),
       ('00000000-0000-4000-8000-000000000012', 'Ofis Müşterisi', '+447700900012', 'konut', 'satin_alma',
        '00000000-0000-4000-8000-000000000003', null, 'Gizli müşteri notu');

insert into public.portfoyler (id, baslik, kategori, islem_tipi, sorumlu_id, mal_sahibi_ad, mal_sahibi_tel)
values ('00000000-0000-4000-8000-000000000021', 'Merkez Test Dairesi', 'konut', 'satilik',
        '00000000-0000-4000-8000-000000000003', 'Gizli Mal Sahibi', '+4915112345678');

-- 2000 sınırının ötesindeki sayfaları da doğrulamak için geçmiş kayıtlar.
insert into public.gosterimler (tarih, portfoy_id, musteri_id, danisman_id, ilgi, sonuc)
select timestamptz '2020-01-01 09:00:00+00' + i * interval '1 second',
  '00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000012',
  '00000000-0000-4000-8000-000000000003', 3, 'dusunuyor'
from generate_series(1, 2001) i;

-- Başka bir danışmanın son gösterilen listesinde telefonun gizli kaldığını doğrular.
insert into public.gosterimler (tarih, portfoy_id, musteri_id, danisman_id, ilgi, sonuc)
values (now() - interval '1 day', '00000000-0000-4000-8000-000000000021',
  '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000002', 3, 'dusunuyor');

insert into public.kk_arsalar (id, mahalle, sahip_ad, sahip_tel, danisman_id)
values ('00000000-0000-4000-8000-000000000031', 'Test Mahallesi', 'Arsa Sahibi', '+33612345678',
        '00000000-0000-4000-8000-000000000003');

insert into public.kk_muteahhitler (id, ad_soyad, telefon, danisman_id)
values ('00000000-0000-4000-8000-000000000032', 'Test Müteahhidi', '+31612345678',
        '00000000-0000-4000-8000-000000000003');

insert into public.kk_sunumlar (arsa_id, muteahhit_id, danisman_id, tarih, sonuc)
values ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000032',
        '00000000-0000-4000-8000-000000000003', (now() at time zone 'Europe/Istanbul')::date, 'sunuldu');

insert into public.gorevler
  (id, danisman_id, olusturan_id, baslik, tarih, saat, hatirlat_dk, oncelik, musteri_id, portfoy_id)
values
  ('00000000-0000-4000-8000-000000000041', '00000000-0000-4000-8000-000000000002',
   '00000000-0000-4000-8000-000000000001', 'Aranacak müşteriyle görüş',
   (now() at time zone 'Europe/Istanbul')::date - 1, '14:00', 15, 'yuksek',
   '00000000-0000-4000-8000-000000000011', null),
  ('00000000-0000-4000-8000-000000000042', '00000000-0000-4000-8000-000000000003',
   '00000000-0000-4000-8000-000000000003', 'Daire dosyasını hazırla',
   (now() at time zone 'Europe/Istanbul')::date, null, 0, 'normal',
   '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000021'),
  ('00000000-0000-4000-8000-000000000043', '00000000-0000-4000-8000-000000000001',
   '00000000-0000-4000-8000-000000000001', 'Ofis toplantısı',
   (now() at time zone 'Europe/Istanbul')::date, '10:30', 5, 'normal', null, null);
