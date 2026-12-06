begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(11);

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';

select lives_ok($$
  select gider_kaydet(null, '{"ad":"Elektrik SQL testi","kategori":"faturalar","tutar":950,"tarih":"2045-01-31"}',
    '{"degisken_tutar":true,"odeme_gunu":31}')
$$, 'Şablon ve ilk gider birlikte oluşturulur');

select ay_giderlerini_hazirla('2045-02-01');
select ay_giderlerini_hazirla('2045-02-20');
select is((select count(*) from giderler where ad = 'Elektrik SQL testi' and ay = '2045-02-01'),
  1::bigint, 'Aynı ay ikinci kez hazırlanırsa kayıt çoğalmaz');
select is((select tarih from giderler where ad = 'Elektrik SQL testi' and ay = '2045-02-01'),
  '2045-02-28'::date, '31. gün Şubat ayında 28’e çekilir');
select ok((select tahmini and tutar = 950 from giderler where ad = 'Elektrik SQL testi' and ay = '2045-02-01'),
  'Değişken gider önceki tutarı kullanır ve tahmini olarak işaretlenir');

select gider_kaydet((select id from giderler where ad = 'Elektrik SQL testi' and ay = '2045-02-01'),
  '{"ad":"Elektrik SQL testi","kategori":"faturalar","tutar":1250,"tarih":"2045-02-28"}');
select ok((select not tahmini from giderler where ad = 'Elektrik SQL testi' and ay = '2045-02-01'),
  'Aylık tutar düzeltmesi tahmini işaretini kaldırır');

select ay_giderlerini_hazirla('2045-03-01');
select ay_giderlerini_hazirla('2045-04-01');
select ay_giderlerini_hazirla('2045-05-01');
select is((select tarih from giderler where ad = 'Elektrik SQL testi' and ay = '2045-04-01'),
  '2045-04-30'::date, '31. gün Nisan ayında 30’a çekilir');
select ok((select tahmini and tutar = 1250 from giderler where ad = 'Elektrik SQL testi' and ay = '2045-03-01'),
  'Yeni ay en yakın geçmiş ayın düzeltilen tutarını kullanır');

update giderler set odendi = true where ad = 'Elektrik SQL testi' and ay = '2045-04-01';
select gider_kalemini_guncelle((select id from gider_kalemleri where ad = 'Elektrik SQL testi'),
  '{"ad":"Enerji SQL testi","tutar":1500,"kategori":"diger"}', '2045-03-01');
select results_eq($$
  select ay, ad, kategori, tutar from giderler where ad in ('Elektrik SQL testi', 'Enerji SQL testi') order by ay
$$, $$
  values ('2045-01-01'::date, 'Elektrik SQL testi'::text, 'faturalar'::text, 950::numeric),
    ('2045-02-01', 'Elektrik SQL testi', 'faturalar', 1250),
    ('2045-03-01', 'Enerji SQL testi', 'diger', 1500),
    ('2045-04-01', 'Elektrik SQL testi', 'faturalar', 1250),
    ('2045-05-01', 'Enerji SQL testi', 'diger', 1500)
$$, 'Güncelleme yalnız belirtilen ay ve sonrasındaki ödenmemiş kayıtları değiştirir');

select gider_kalemini_guncelle((select id from gider_kalemleri where ad = 'Enerji SQL testi'),
  '{"bitis_ayi":"2045-03-01"}', '2045-03-01');
select ay_giderlerini_hazirla('2045-05-01');
select ay_giderlerini_hazirla('2045-06-01');
select is((select count(*) from giderler where ad in ('Elektrik SQL testi', 'Enerji SQL testi') and ay > '2045-03-01'),
  1::bigint, 'Bitiş sonrasındaki ödenmemiş kayıt silinir ve yeniden oluşmaz');
select ok((select odendi from giderler where ad = 'Elektrik SQL testi' and ay = '2045-04-01'),
  'Bitiş sonrasındaki ödenmiş kayıt korunur');

select gider_kaydet(null, '{"ad":"Tek sefer SQL testi","kategori":"diger","tutar":160,"tarih":"2045-06-01"}');
select ay_giderlerini_hazirla('2045-07-01');
select is((select array_agg(ay) from giderler where ad = 'Tek sefer SQL testi'),
  array['2045-06-01'::date], 'Tek seferlik gider yalnız kendi ayında bulunur');

select * from finish();
rollback;
