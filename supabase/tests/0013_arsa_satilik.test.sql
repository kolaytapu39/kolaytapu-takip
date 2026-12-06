begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(5);

select is(arsa_eski_talep_metni(30.0, ' 15 daire '), E'%30\n15 daire', 'Oran ve talepler birleştirilir');
select is(arsa_eski_talep_metni(32.50, null), '%32.5', 'Ondalık oranın sondaki sıfırı atılır');
select is(arsa_eski_talep_metni(null, '1 dükkân'), '1 dükkân', 'Oran yoksa talepler korunur');
select is(arsa_eski_talep_metni(null, ' '), null, 'Boş talepler null olur');
select is(char_length(arsa_eski_talep_metni(40, repeat('ş', 510))), 500, 'Sınır karakter sayısıyla uygulanır');

select * from finish();
rollback;
