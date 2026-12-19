begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(6);
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

insert into satislar (id, portfoy_id, musteri_id, danisman_id, islem_tipi, tutar, alici_komisyon, danisman_payi_yuzde, durum, beklenen_tarih)
select id::uuid, '00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000012',
  kisi::uuid, tur, 10000, 1000, 40, 'onaylandi', '2045-07-10'
from (values
  ('00000000-0000-4000-8000-000000001101','00000000-0000-4000-8000-000000000001','satis'),
  ('00000000-0000-4000-8000-000000001102','00000000-0000-4000-8000-000000000003','kiralama')
) as s(id,kisi,tur);
set local role authenticated;
select is((select beklenen from broker_kazanc_ozeti() where ay='2045-07-01'), 1600::numeric, 'Beklenen ofis ve kendi danışmanlık payı');
select is((select danisman_hakedis from broker_kazanc_ozeti() where ay='2045-07-01'), 0::numeric, 'Onay kazanç değildir');
select satis_tahsil_et('00000000-0000-4000-8000-000000001101','{}','2021-04-20');
select satis_tahsil_et('00000000-0000-4000-8000-000000001102','{}','2021-04-21');
select is_empty($$select ay from broker_kazanc_ozeti() where ay='2045-07-01'$$, 'Tahsil edilenler beklenenden çıkar');
select is((select danisman_hakedis from broker_kazanc_ozeti() where ay='2021-04-01'), 1600::numeric, 'Tahsil ayında iki ofis payı ve kendi hakedişi');
select is((select danisman_hakedis from broker_kazanc_ozeti(true) where ay='2021-04-01'), 2000::numeric, 'Ofis toplamı');
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';
select is_empty($$select * from broker_kazanc_ozeti()$$, 'Danışman broker kazancı göremez');
select * from finish();
rollback;
