begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(7);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000003';

select throws_ok($$
  select gosterimleri_kaydet('00000000-0000-4000-8000-000000000012', '2045-04-09 13:00+03', '2045-04-10', null,
    '[{"disaridan_adres":"İlk ev","ilgi":3,"sonuc":"begendi"},{"disaridan_adres":"Hatalı ev","ilgi":0,"sonuc":"begendi"}]')
$$, '23514', null, 'İkinci evin ilgi değeri kısıtı ihlal eder');
select is((select count(*) from gosterimler where tarih = '2045-04-09 13:00+03'),
  0::bigint, 'İlk ev de kaydedilmez');

select throws_ok($$
  select gosterimleri_kaydet('00000000-0000-4000-8000-000000000011', '2045-04-09 13:00+03', null, null,
    '[{"disaridan_adres":"İlk ev","ilgi":3,"sonuc":"begendi"}]')
$$, '42501', null, 'Danışman başkasının müşterisi için gösterim ekleyemez');

select throws_ok($$
  select gosterimleri_kaydet('00000000-0000-4000-8000-000000000012', '2045-04-09 13:00+03', null, null,
    '[{"portfoy_id":"00000000-0000-4000-8000-000000000021","ilgi":3,"sonuc":"begendi"},
      {"portfoy_id":"00000000-0000-4000-8000-000000000021","ilgi":2,"sonuc":"dusunuyor"}]')
$$, '22023', 'Aynı portföy bir kez eklenebilir.', 'Aynı portföy tekrar edemez');

select lives_ok($$
  select gosterimleri_kaydet('00000000-0000-4000-8000-000000000012', '2045-04-09 13:00+03', '2045-04-10', 'Genel not',
    '[{"portfoy_id":"00000000-0000-4000-8000-000000000021","ilgi":3,"sonuc":"begendi"},
      {"disaridan_adres":"İkinci ev","ilgi":2,"sonuc":"dusunuyor"}]')
$$, 'İki ayrı ev birlikte kaydedilir');

select results_eq($$
  select ziyaret_sirasi::int, ilgi::int, sonuc, takip_tarihi, notlar
  from gosterimler where tarih = '2045-04-09 13:00+03' order by ziyaret_sirasi
$$, $$
  values (1, 3, 'begendi'::text, '2045-04-10'::date, 'Genel not'::text),
         (2, 2, 'dusunuyor'::text, null::date, 'Genel not')
$$, 'Her satır kendi seçimlerini ve ortak notu saklar, takip tarihi yalnız ilk satırdadır');

select results_eq($$
  select baslik, portfoy_id from gorevler where musteri_id = '00000000-0000-4000-8000-000000000012' and tarih = '2045-04-10'
$$, $$
  values ('Ofis Müşterisi – gösterim dönüşü (2 ev)'::text, '00000000-0000-4000-8000-000000000021'::uuid)
$$, 'Hatırlatma için yalnız ilk eve bağlı tek görev açılır');

select * from finish();
rollback;
