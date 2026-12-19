import assert from 'node:assert/strict'
import { Blob } from 'node:buffer'
import { env } from 'node:process'
import { URL } from 'node:url'
import { randomUUID } from 'node:crypto'
import { before, test } from 'node:test'
import { createClient } from '@supabase/supabase-js'

const url = new URL(env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321')
assert.ok(['127.0.0.1', 'localhost'].includes(url.hostname), 'RLS testleri yalnız yerel Supabase üzerinde çalışır')
assert.ok(env.VITE_SUPABASE_ANON_KEY, 'Yerel Supabase anon anahtarı gerekli')
const client = () => createClient(url.href, env.VITE_SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const anon = client()
const advisor = client()
const broker = client()
const advisorA = '00000000-0000-4000-8000-000000000002'
const advisorB = '00000000-0000-4000-8000-000000000003'
const customerA = '00000000-0000-4000-8000-000000000011'
const customerB = '00000000-0000-4000-8000-000000000012'
const property = '00000000-0000-4000-8000-000000000021'

function success(response) {
  assert.ifError(response.error)
  return response.data
}

before(async () => {
  for (const [account, email] of [[advisor, 'danisman-b@example.test'], [broker, 'broker@example.test']]) {
    success(await account.auth.signInWithPassword({ email, password: 'Yerel-Test-2026!' }))
  }
})

test('danışman başka danışmanın telefon ve notlarını okuyamaz', async () => {
  const columns = 'id,telefon,notlar'
  assert.equal(success(await broker.from('musteriler').select(columns).eq('id', customerA)).length, 1)
  assert.equal(success(await advisor.from('musteriler').select(columns).eq('id', customerB)).length, 1)
  assert.deepEqual(success(await advisor.from('musteriler').select(columns).eq('id', customerA)), [])
  const rows = success(await advisor.rpc('ofis_musterileri'))
  assert.ok(rows.some(row => row.id === customerA))
  assert.ok(rows.every(row => !('telefon' in row) && !('notlar' in row)))
})

test('mal sahibi sütunları ofis portföyünden okunamaz', async () => {
  // Testin mal sahibi olan portföyü danışman B’ye aittir, bu kontrolü danışman A yapar.
  const other = client()
  success(await other.auth.signInWithPassword({ email: 'danisman-a@example.test', password: 'Yerel-Test-2026!' }))
  assert.equal(success(await other.from('portfoyler').select('id').eq('id', property)).length, 1)
  assert.equal((await other.from('portfoyler').select('mal_sahibi_ad,mal_sahibi_tel').eq('id', property)).error?.code, '42501')
  assert.deepEqual(success(await other.rpc('portfoy_mal_sahibi', { portfoy: property })), [])
  assert.equal(success(await broker.rpc('portfoy_mal_sahibi', { portfoy: property }))[0].mal_sahibi_tel, '+4915112345678')
})

test('danışman kendi profil rolünü yükseltemez', async () => {
  const response = await advisor.from('profiles').update({ rol: 'broker' }).eq('id', advisorB).select('id')
  if (response.error) assert.equal(response.error.code, '42501')
  else assert.deepEqual(response.data, [])
  assert.equal(success(await advisor.from('profiles').select('rol').eq('id', advisorB).single()).rol, 'danisman')
  assert.equal(success(await advisor.rpc('is_broker')), false)
})

test('danışmanın şablon tablosuna erişimi yoktur', async () => {
  assert.ok(success(await broker.from('whatsapp_sablonlari').select('id')).length > 0)
  assert.deepEqual(success(await advisor.from('whatsapp_sablonlari').select('id,metin')), [])
  assert.equal((await advisor.from('whatsapp_sablonlari').insert({ baslik: 'Test', metin: 'Test' })).error?.code, '42501')
  const active = success(await advisor.rpc('aktif_whatsapp_sablonlari'))
  assert.ok(active.length > 0 && active.every(row => row.aktif && !('created_by' in row)))
})

test('danışman kendi hatasını ekler, başka kullanıcı adına yazamaz veya kayıt okuyamaz', async () => {
  const record = { sayfa: '/rls-test', mesaj: randomUUID() }
  const brokerId = '00000000-0000-4000-8000-000000000001'
  assert.equal((await advisor.from('hata_kayitlari').insert({ ...record, kullanici_id: brokerId })).error?.code, '42501')
  assert.equal((await advisor.from('hata_kayitlari').insert({ ...record, mesaj: 'x'.repeat(1001) })).error?.code, '23514')
  success(await advisor.from('hata_kayitlari').insert(record))
  try {
    assert.deepEqual(success(await advisor.from('hata_kayitlari').select('id').eq('mesaj', record.mesaj)), [])
    assert.deepEqual(success(await advisor.from('hata_kayitlari').delete().eq('mesaj', record.mesaj).select('id')), [])
    const stored = success(await broker.from('hata_kayitlari').select('id,kullanici_id').eq('mesaj', record.mesaj).single())
    assert.equal(stored.kullanici_id, advisorB)
  } finally {
    assert.equal(success(await broker.from('hata_kayitlari').delete().eq('mesaj', record.mesaj).select('id')).length, 1)
  }
})

test('anon uygulama tablolarını, satış view’ını ve ofis RPC’lerini okuyamaz', async () => {
  const tables = ['profiles', 'portfoyler', 'musteriler', 'gosterimler', 'satislar', 'satis_komisyonlari', 'satis_duzeltmeleri', 'satis_hakedis_duzeltmeleri',
    'sahibinden_ilanlar', 'sahibinden_danisman_eslesme', 'kk_arsalar', 'kk_muteahhitler', 'kk_sunumlar',
    'whatsapp_sablonlari', 'hata_kayitlari', 'gorevler']
  for (const table of tables) {
    const { error } = await anon.from(table).select('id').limit(1)
    assert.equal(error?.code, '42501', table)
  }
  for (const [rpc, args] of [
    ['gosterimleri_kaydet', { p_musteri: customerB, p_tarih: new Date().toISOString(), p_takip_tarihi: null, p_notlar: null, p_evler: [] }],
    ['danisman_satislarim'], ['kazanc_ozeti'], ['broker_varsayilan_payi'],
    ['gosterim_portfoyleri', { p_danisman: null, p_arama: '', p_satilanlar: false }],
    ['satis_duzeltme_gecmisim', { p_satis: randomUUID() }],
    ['danisman_satis_kaydet', { p_satis: null, p_degerler: {} }],
  ]) assert.equal((await anon.rpc(rpc, args)).error?.code, '42501', rpc)
  assert.ok((await anon.rpc('ofis_gosterimleri')).error)
  assert.ok((await anon.rpc('aktif_whatsapp_sablonlari')).error)
  assert.equal((await anon.from('hata_kayitlari').insert({ sayfa: '/', mesaj: 'Anonim' })).error?.code, '42501')
})

test('ofis geçmişi 2000 satırdan sonra sayfalanır', async () => {
  const response = await advisor.rpc('ofis_gosterimleri', {
    p_bas: '2020-01-01T00:00:00Z', p_bit: '2020-01-02T00:00:00Z',
  }, { count: 'exact' }).select('id,tarih').order('tarih', { ascending: false }).order('id').range(2000, 2049)
  assert.equal(success(response).length, 1)
  assert.equal(response.count, 2001)
})

test('telefon çakışması yabancı biçimde ve +90 biçiminde bulunur', async () => {
  assert.equal(success(await advisor.rpc('musteri_telefon_kontrol', { tel: '+90 (555) 000 00 11' })), 'Danışman A')
  assert.equal(success(await broker.rpc('musteri_telefon_kontrol', { tel: '+44 (7700) 900012' })), 'Danışman B')
})

const taskA = '00000000-0000-4000-8000-000000000041'
const taskB = '00000000-0000-4000-8000-000000000042'
const taskBroker = '00000000-0000-4000-8000-000000000043'
const taskInput = () => ({ baslik: randomUUID(), tarih: '2026-12-07' })

test('danışman başka danışmanın görevini okuyamaz, güncelleyemez veya silemez', async () => {
  const table = () => advisor.from('gorevler')
  const own = success(await table().select('id').in('id', [taskA, taskB, taskBroker]))
  assert.deepEqual(own, [{ id: taskB }])
  assert.deepEqual(success(await table().update({ tamamlandi: true }).eq('id', taskA).select('id')), [])
  assert.deepEqual(success(await table().delete().eq('id', taskA).select('id')), [])
  assert.deepEqual(success(await broker.from('gorevler').select('id,tamamlandi').eq('id', taskA).single()),
    { id: taskA, tamamlandi: false })
})

test('danışman görevini başkasına atayamaz veya başkasının müşterisini bağlayamaz', async () => {
  const table = () => advisor.from('gorevler')
  assert.equal((await table().insert({ ...taskInput(), danisman_id: advisorA })).error?.code, '42501')
  assert.equal((await table().update({ danisman_id: advisorA, musteri_id: null }).eq('id', taskB)).error?.code, '42501')
  assert.equal((await table().insert({ ...taskInput(), musteri_id: customerA })).error?.code, '23514')
  assert.equal((await table().update({ musteri_id: customerA }).eq('id', taskB)).error?.code, '23514')
  assert.deepEqual(success(await table().select('danisman_id,musteri_id').eq('id', taskB).single()),
    { danisman_id: advisorB, musteri_id: customerB })
})

test('broker tüm danışmanların görevlerini görür ve danışmana görev atar', async () => {
  const table = () => broker.from('gorevler')
  const seeded = [taskA, taskB, taskBroker]
  const visible = success(await table().select('id').in('id', seeded).order('id'))
  assert.deepEqual(visible.map(row => row.id), seeded)

  const assigned = success(await table().insert({ ...taskInput(), danisman_id: advisorB, musteri_id: customerA })
    .select('id').single())
  try {
    const row = success(await advisor.from('gorevler')
      .select('danisman_id,gorev_atayan_adi,musteri:musteriler(ad_soyad)').eq('id', assigned.id).single())
    assert.deepEqual(row, { danisman_id: advisorB, gorev_atayan_adi: 'Test Broker', musteri: null })
  } finally {
    assert.deepEqual(success(await table().delete().eq('id', assigned.id).select('id')), [assigned])
  }
})

test('anon görev ekleyemez, güncelleyemez veya silemez', async () => {
  const table = () => anon.from('gorevler')
  assert.equal((await table().insert(taskInput())).error?.code, '42501')
  assert.equal((await table().update({ tamamlandi: true }).eq('id', taskB)).error?.code, '42501')
  assert.equal((await table().delete().eq('id', taskB)).error?.code, '42501')
})

test('bugün ve yarın sorgusu RLS, danışman filtresi ve açık görev sırasını korur', async () => {
  const bugun = '2080-12-31'
  const yarin = '2081-01-01'
  const table = () => broker.from('gorevler')
  const rows = success(await table().insert([
    { ...taskInput(), tarih: bugun, danisman_id: advisorB, tamamlandi: true },
    { ...taskInput(), tarih: yarin, danisman_id: advisorB },
    { ...taskInput(), tarih: yarin, danisman_id: advisorB, saat: '09:00' },
    { ...taskInput(), tarih: yarin, danisman_id: advisorB, tamamlandi: true },
    { ...taskInput(), tarih: yarin, danisman_id: advisorA },
  ], { defaultToNull: false }).select('id'))
  const [today, untimed, timed, , other] = rows.map(row => row.id)
  const ids = async (account, danisman) => success(await account.rpc('gorevler_bugun_yarin', { bugun, danisman })
    .select('id,tarih,saat').order('tarih').order('saat', { nullsFirst: false }).order('id')).map(row => row.id)
  try {
    assert.deepEqual(await ids(advisor), [today, timed, untimed])
    assert.deepEqual(await ids(advisor, advisorA), [])
    assert.deepEqual(await ids(broker, advisorA), [other])
    assert.deepEqual(new Set(await ids(broker)), new Set([today, timed, untimed, other]))
    assert.equal(success(await advisor.rpc('acik_gorev_sayilari', { bugun }).single()).yarin, 2)
    assert.ok((await anon.rpc('gorevler_bugun_yarin', { bugun })).error)
    assert.ok((await anon.rpc('acik_gorev_sayilari', { bugun })).error)
  } finally {
    success(await table().delete().in('id', rows.map(row => row.id)))
  }
})

test('arsa ofis RPC’si işlem alanlarını döndürür ve başka danışmanın telefonunu gizler', async () => {
  const id = '00000000-0000-4000-8000-000000000031'
  const other = client()
  success(await other.auth.signInWithPassword({ email: 'danisman-a@example.test', password: 'Yerel-Test-2026!' }))
  assert.deepEqual(success(await other.from('kk_arsalar').select('sahip_tel').eq('id', id)), [])
  assert.equal(success(await advisor.from('kk_arsalar').select('sahip_tel').eq('id', id).single()).sahip_tel, '+33612345678')
  const defaultPlot = success(await other.rpc('kk_arsalar_ofis').select('id,islem_turu,fiyat,talep_metni').eq('id', id).single())
  assert.deepEqual(defaultPlot, { id, islem_turu: 'kat_karsiligi', fiyat: null, talep_metni: null })
  assert.ok((await other.rpc('kk_arsalar_ofis').select('id,sahip_tel').eq('id', id)).error)
  assert.ok((await anon.rpc('kk_arsalar_ofis')).error)

  const input = { mahalle: 'Test', sahip_ad: 'Sahibi', sahip_tel: '5550000099', islem_turu: 'satilik' }
  assert.equal((await advisor.from('kk_arsalar').insert(input)).error?.code, '23514')
  assert.equal((await advisor.from('kk_arsalar').insert({ ...input, fiyat: -1 })).error?.code, '23514')
  assert.equal((await advisor.from('kk_arsalar').insert({ ...input, fiyat: 1, talep_metni: 'a'.repeat(501) })).error?.code, '23514')

  const sale = success(await advisor.from('kk_arsalar').insert({ ...input, fiyat: 123456 }).select('id').single())
  try {
    const plot = success(await other.rpc('kk_arsalar_ofis').select('id,islem_turu,fiyat,talep_metni').eq('id', sale.id).single())
    assert.deepEqual(plot, { id: sale.id, islem_turu: 'satilik', fiyat: 123456, talep_metni: null })
    assert.deepEqual(success(await other.from('kk_arsalar').select('sahip_tel').eq('id', sale.id)), [])
  } finally {
    success(await broker.from('kk_arsalar').delete().eq('id', sale.id))
  }
})

test('satış ve kiralama hakedişleri danışmana özel, onay ve düzeltme brokera ait', async () => {
  const portfolio = success(await broker.from('portfoyler').insert({
    baslik: 'RLS Satış Onayı', kategori: 'arsa', islem_tipi: 'satilik',
  }).select('id').single()).id
  const sales = account => account.from('satislar')
  const corrections = account => account.from('satis_duzeltmeleri')
  const input = { portfoy_id: portfolio, musteri_id: customerB, islem_tipi: 'satis', tutar: 1000, alici_komisyon: 100 }
  const editable = { portfoy_id: portfolio, musteri_id: customerB, islem_tipi: 'satis', tutar: 1000, durum: 'onay_bekliyor', beklenen_tarih: '2035-01-10' }
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date())
  const collect = (id, values = {}) => ({ p_satis: id, p_degerler: values, p_tahsil_tarihi: today })
  const save = (values, id = null) => advisor.rpc('danisman_satis_kaydet', { p_satis: id, p_degerler: values })
  const ownSales = () => advisor.rpc('danisman_satislarim').eq('portfoy_id', portfolio)
  const setDefault = value => broker.from('profiles').update({ varsayilan_danisman_payi_yuzde: value }).eq('id', advisorB)
  try {
    assert.equal((await sales(advisor).insert(input)).error?.code, '42501')
    assert.equal((await save({ ...editable, durum: 'tamamlandi' })).error?.code, '42501')
    assert.equal((await save({ ...editable, durum: 'onaylandi' })).error?.code, '42501')
    assert.equal((await save({ ...editable, beklenen_tarih: null })).error?.code, '42501')
    assert.equal((await save({ ...editable, musteri_id: customerA })).error?.code, '42501')
    assert.equal((await save({ ...editable, danisman_payi_yuzde: 90 })).error?.code, '22023')
    assert.equal((await advisor.from('profiles').select('varsayilan_danisman_payi_yuzde').eq('id', advisorB)).error?.code, '42501')
    assert.equal(success(await advisor.rpc('broker_varsayilan_payi')), null)

    success(await setDefault(25))
    const sale = { id: success(await save({ ...editable, alici_komisyon: 100 })) }
    const rental = success(await save({ ...editable, islem_tipi: 'kiralama', satici_komisyon: 200 }))
    assert.deepEqual(success(await sales(broker).select('danisman_payi_yuzde').eq('id', sale.id).single()), { danisman_payi_yuzde: 25 })
    assert.deepEqual(success(await sales(advisor).select('danisman_payi_yuzde,alici_komisyon,satici_komisyon').eq('id', sale.id)), [])
    assert.deepEqual(success(await advisor.from('satis_komisyonlari').select('toplam_komisyon,ofis_payi,danisman_payi_yuzde').eq('id', sale.id)), [])
    assert.equal((await save({ ...editable, danisman_payi_yuzde: 80 }, sale.id)).error?.code, '22023')
    assert.equal((await save({ ...editable, alici_komisyon: 80 }, sale.id)).error?.code, '22023')
    assert.equal(success(await save({ ...editable, notlar: 'Bekleyen işlem güncellendi' }, sale.id)), sale.id)
    assert.equal((await save({ ...editable, durum: 'tamamlandi' }, sale.id)).error?.code, '42501')
    assert.ok(success(await ownSales()).every(row => row.danisman_hakedis === null))
    const approval = { p_satis: sale.id, p_degerler: { danisman_payi_yuzde: 50 } }
    const correction = { p_satis: sale.id, p_degerler: { tutar: 2000, alici_komisyon: 300 }, p_gerekce: 'Komisyon mutabakatı' }
    assert.equal((await advisor.rpc('satis_onayla', approval)).error?.code, '42501')
    assert.equal((await advisor.rpc('satis_duzelt', correction)).error?.code, '42501')
    const postpone = { p_satis: sale.id, p_yeni_tarih: '2035-02-10', p_not: 'Tapu randevusu değişti' }
    const cancel = { p_satis: sale.id, p_gerekce: 'Taraflar vazgeçti' }
    for (const [rpc, args] of [['satis_tahsil_et', collect(sale.id)], ['satis_ertele', postpone], ['satis_iptal', cancel]]) {
      assert.equal((await advisor.rpc(rpc, args)).error?.code, '42501')
    }
    assert.equal((await broker.rpc('satis_tahsil_et', collect(sale.id))).error?.code, '22023')
    assert.equal((await sales(broker).update({ durum: 'tamamlandi' }).eq('id', sale.id)).error?.code, '42501')
    const pending = success(await advisor.rpc('kazanc_ozeti')).find(row => row.ay === null)
    assert.equal(pending.beklenen, 0)
    assert.equal(pending.toplam_komisyon, null)
    assert.equal(pending.ofis_payi, null)
    assert.equal(success(await broker.rpc('kazanc_ozeti', { p_danisman: advisorB })).find(row => row.ay === null).onay_bekleyen_adet, 2)

    assert.equal(success(await broker.rpc('satis_onayla', approval)), sale.id)
    assert.equal((await broker.rpc('satis_onayla', approval)).error?.code, '22023')
    assert.equal((await save({ ...editable, tutar: 2000 }, sale.id)).error?.code, '42501')
    const calendar = (account, start, end) => account.rpc('ofis_beklenen_islemler', { p_bas: start, p_bit: end })
    const expected = success(await advisor.rpc('kazanc_ozeti')).find(row => row.ay === '2035-01-01')
    assert.equal(expected.beklenen, 50)
    assert.equal(expected.danisman_hakedis, 0)
    assert.equal(expected.ofis_payi, null)
    assert.equal(expected.beklenen_ofis_payi, null)
    assert.ok(success(await calendar(advisor, '2035-01-10', '2035-01-11')).some(row => row.id === sale.id))
    assert.equal(success(await broker.rpc('satis_ertele', postpone)), sale.id)
    assert.ok(!success(await calendar(advisor, '2035-01-10', '2035-01-11')).some(row => row.id === sale.id))
    assert.ok(success(await calendar(advisor, '2035-02-10', '2035-02-11')).some(row => row.id === sale.id))
    assert.equal(success(await broker.rpc('satis_tahsil_et', collect(sale.id))), sale.id)
    const completed = success(await sales(broker).select('tamamlanma_tarihi').eq('id', sale.id).single())
    assert.ok(completed.tamamlanma_tarihi)
    assert.equal(success(await broker.rpc('satis_onayla', { p_satis: rental, p_degerler: { beklenen_tarih: today } })), rental)
    for (let i = 0; i < 2; i++) success(await broker.rpc('tahsilat_gorevlerini_hazirla'))
    const reminders = () => broker.from('gorevler').select('tamamlandi').eq('tahsilat_satis_id', rental)
    assert.deepEqual(success(await reminders()), [{ tamamlandi: false }])
    assert.equal(success(await broker.rpc('satis_tahsil_et', collect(rental, { tutar: 1200 }))), rental)
    assert.deepEqual(success(await reminders()), [{ tamamlandi: true }])
    assert.ok(success(await advisor.rpc('satis_duzeltme_gecmisim', { p_satis: rental }))
      .some(row => row.alan === 'danisman_hakedis' && row.gerekce === 'tahsilatta düzeltildi'))
    assert.equal(success(await broker.from('portfoyler').select('durum').eq('id', portfolio).single()).durum, 'kiralandi')
    assert.equal((await sales(broker).update({ tutar: 2000 }).eq('id', sale.id)).error?.code, '42501')
    assert.equal((await sales(broker).update({ durum: 'onay_bekliyor' }).eq('id', sale.id)).error?.code, '42501')
    assert.equal((await broker.rpc('satis_duzelt', { ...correction, p_gerekce: '   ' })).error?.code, '22023')
    assert.deepEqual(success(await corrections(broker).select('id').eq('satis_id', sale.id)), [])
    assert.equal(success(await broker.rpc('satis_duzelt', correction)), sale.id)
    assert.deepEqual(success(await sales(broker).select('tamamlanma_tarihi').eq('id', sale.id).single()), completed)

    const otherSale = success(await sales(broker).insert({
      ...input, musteri_id: customerA, danisman_id: advisorA, danisman_payi_yuzde: 100, beklenen_tarih: today,
    }).select('id').single())
    success(await broker.rpc('satis_onayla', { p_satis: otherSale.id, p_degerler: {} }))
    assert.ok(!success(await calendar(advisor, today, '2099-01-01')).some(row => row.id === otherSale.id))
    success(await broker.rpc('satis_tahsil_et', collect(otherSale.id)))
    success(await broker.rpc('satis_duzelt', { ...correction, p_satis: otherSale.id }))
    assert.deepEqual(success(await corrections(advisor).select('*').eq('satis_id', sale.id)), [])
    assert.deepEqual(success(await advisor.rpc('satis_duzeltme_gecmisim', { p_satis: otherSale.id })), [])
    assert.ok((await save(editable, otherSale.id)).error)
    const rows = success(await ownSales())
    assert.equal(rows.length, 2)
    assert.ok(rows.every(row => ['alici_komisyon', 'satici_komisyon', 'toplam_komisyon', 'ofis_payi', 'danisman_payi_yuzde']
      .every(field => !(field in row))))
    assert.ok(!rows.some(row => row.id === otherSale.id))
    assert.equal(rows.find(row => row.id === sale.id).danisman_hakedis, 150)
    assert.equal(rows.find(row => row.id === sale.id).notlar, 'Bekleyen işlem güncellendi')
    assert.equal(rows.find(row => row.id === sale.id).duzeltildi, true)
    assert.equal(rows.find(row => row.id === rental).danisman_hakedis, 50)
    const history = success(await advisor.rpc('satis_duzeltme_gecmisim', { p_satis: sale.id })
      .select('alan,eski_deger,yeni_deger,gerekce').order('alan'))
    assert.deepEqual(history, [
      { alan: 'danisman_hakedis', eski_deger: 50, yeni_deger: 150, gerekce: correction.p_gerekce },
      { alan: 'tutar', eski_deger: 1000, yeni_deger: 2000, gerekce: correction.p_gerekce },
    ])
    const [audited] = success(await corrections(broker).select('*').eq('satis_id', sale.id).limit(1))
    assert.equal(audited.duzelten_id, '00000000-0000-4000-8000-000000000001')
    const { id, ...entry } = audited
    assert.equal((await corrections(broker).insert(entry)).error?.code, '42501')
    assert.equal((await corrections(broker).update({ gerekce: 'Yeni not' }).eq('id', id)).error?.code, '42501')
    assert.equal((await corrections(broker).delete().eq('id', id)).error?.code, '42501')
    const dateArgs = { p_bas: '2000-01-01', p_bit: '2099-01-01', p_danisman: advisorA }
    const mine = success(await advisor.rpc('kazanc_ozeti', dateArgs)).find(row => row.ay)
    const theirs = success(await broker.rpc('kazanc_ozeti', dateArgs)).find(row => row.ay)
    assert.equal(mine.satis_adedi, 2)
    assert.equal(mine.danisman_hakedis, 200)
    assert.equal(mine.satis_hakedis, 150)
    assert.equal(mine.kiralama_hakedis, 50)
    assert.equal(mine.ofis_payi, null)
    assert.equal(mine.toplam_komisyon, null)
    assert.equal(theirs.danisman_hakedis, 300)
    assert.equal(theirs.toplam_komisyon, 300)
    assert.equal(theirs.ofis_payi, 0)

    const cancelled = success(await save({ ...editable, beklenen_tarih: today }))
    success(await broker.rpc('satis_onayla', { p_satis: cancelled, p_degerler: {} }))
    success(await broker.rpc('tahsilat_gorevlerini_hazirla'))
    assert.equal(success(await broker.rpc('satis_iptal', { ...cancel, p_satis: cancelled })), cancelled)
    assert.equal((await broker.rpc('satis_tahsil_et', collect(cancelled))).error?.code, '22023')
    assert.deepEqual(success(await broker.from('gorevler').select('tamamlandi').eq('tahsilat_satis_id', cancelled)), [{ tamamlandi: true }])
    assert.equal(success(await broker.from('satis_durum_gecmisi').select('notlar').eq('satis_id', cancelled).single()).notlar, cancel.p_gerekce)
  } finally {
    success(await setDefault(null))
    success(await broker.from('portfoyler').delete().eq('id', portfolio))
  }
})


test('gösterim portföy sorgusu sorumluyu ve Türkçe duyarsız aramayı SQL’de uygular', async () => {
  const search = (id, term) => advisor.rpc('gosterim_portfoyleri', {
    p_danisman: id, p_arama: term, p_satilanlar: false,
  }).select('id,baslik,fiyat,created_at,tamamlandi').order('tamamlandi').order('fiyat', { nullsFirst: false })
  const own = success(await search(advisorB, 'merkez test').range(0, 0))
  assert.equal(own[0].id, property)
  assert.deepEqual(success(await search(advisorA, 'merkez test')), [])
  assert.equal((await advisor.rpc('gosterim_portfoyleri', {
    p_danisman: advisorB, p_arama: '', p_satilanlar: false,
  }).select('mal_sahibi_tel')).data, null)
})

test('gider ve düzenli ödeme CRUD işlemleri ile RPC’leri yalnız broker kullanır', async () => {
  const name = randomUUID()
  const month = '2099-02-01'
  const values = { ad: name, kategori: 'kira', tutar: 450 }
  const templateInput = { ...values, baslangic_ayi: month, odeme_gunu: 31 }
  const template = success(await broker.from('gider_kalemleri').insert(templateInput).select('id').single())
  const expenseInput = { ...values, ay: month, tarih: month, kalem_id: template.id }

  try {
    const expense = success(await broker.from('giderler').insert(expenseInput).select('id').single())
    for (const [table, input, id] of [
      ['gider_kalemleri', templateInput, template.id],
      ['giderler', expenseInput, expense.id],
    ]) {
      assert.equal(success(await broker.from(table).select('id').eq('id', id)).length, 1)
      assert.deepEqual(success(await advisor.from(table).select('id').eq('id', id)), [])
      assert.equal((await advisor.from(table).insert(input)).error?.code, '42501')
      assert.deepEqual(success(await advisor.from(table).update({ tutar: 1 }).eq('id', id).select('id')), [])
      assert.deepEqual(success(await advisor.from(table).delete().eq('id', id).select('id')), [])
      assert.equal((await anon.from(table).select('id')).error?.code, '42501')
      assert.equal((await anon.from(table).insert(input)).error?.code, '42501')
      assert.equal((await anon.from(table).update({ tutar: 1 }).eq('id', id)).error?.code, '42501')
      assert.equal((await anon.from(table).delete().eq('id', id)).error?.code, '42501')
      assert.equal(success(await broker.from(table).select('tutar').eq('id', id).single()).tutar, 450)
    }

    for (const account of [advisor, anon]) {
      for (const [rpc, args] of [
        ['ay_giderlerini_hazirla', { p_ay: month }],
        ['gider_kalemini_guncelle', { p_kalem: template.id, p_degerler: { tutar: 1 }, p_bu_aydan: month }],
        ['gider_kaydet', { p_gider: expense.id, p_degerler: { ...values, tarih: month } }],
      ]) assert.equal((await account.rpc(rpc, args)).error?.code, '42501', rpc)
    }
  } finally {
    success(await broker.from('giderler').delete().eq('kalem_id', template.id))
    success(await broker.from('gider_kalemleri').delete().eq('id', template.id))
  }
})

test('özel takvim dosyalarını yalnız kendi klasöründeki oturum sahibi yönetir', async () => {
  const owner = client()
  success(await owner.auth.signInWithPassword({ email: 'danisman-a@example.test', password: 'Yerel-Test-2026!' }))
  const file = randomUUID() + '.ics'
  const path = advisorA + '/' + file
  const absent = advisorA + '/' + randomUUID() + '.ics'
  const calendar = owner.storage.from('takvim')
  const options = { contentType: 'text/calendar; charset=utf-8', upsert: true }
  const ics = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nEND:VCALENDAR\r\n'
  const payload = new Blob([ics], { type: options.contentType })

  success(await calendar.upload(path, payload, options))
  try {
    success(await calendar.upload(path, payload, options))
    assert.equal(await success(await calendar.download(path)).text(), ics)
    assert.ok(success(await calendar.createSignedUrl(path, 300)).signedUrl)
    assert.equal((await globalThis.fetch(calendar.getPublicUrl(path).data.publicUrl)).ok, false)

    for (const account of [advisor, broker, anon]) {
      const other = account.storage.from('takvim')
      assert.ok((await other.upload(absent, payload, options)).error)
      assert.ok((await other.upload(path, payload, options)).error)
      assert.ok((await other.download(path)).error)
      assert.ok((await other.createSignedUrl(path, 300)).error)
      await other.remove([path])
      assert.equal(await success(await calendar.download(path)).text(), ics)
    }
    assert.ok((await anon.storage.from('takvim').upload(advisorB + '/' + file, payload, options)).error)
  } finally {
    success(await calendar.remove([path]))
  }
})

test('oturum için gereken profil sütunları okunur ve komisyon sütunu korumalı kalır', async () => {
  for (const [account, id, role] of [
    [advisor, advisorB, 'danisman'],
    [broker, '00000000-0000-4000-8000-000000000001', 'broker'],
  ]) {
    const ownProfile = columns => account.from('profiles').select(columns).eq('id', id).single()
    const profile = success(await ownProfile('id,ad_soyad,email,rol,aktif'))
    assert.equal(profile.rol, role)
    assert.equal(profile.aktif, true)
    assert.equal((await ownProfile('*')).error?.code, '42501')
    assert.equal((await ownProfile('varsayilan_danisman_payi_yuzde')).error?.code, '42501')
  }
})

test('çoklu gösterim RPC atomik çalışır, RLS uygular ve bir hatırlatma açar', async () => {
  const own = { portfoy_id: property, ilgi: 4, sonuc: 'begendi' }
  const outside = { disaridan_adres: 'Dış adres', ilgi: 2, sonuc: 'teklif_verdi', teklif_tutari: 1200000 }
  const note = randomUUID()
  const date = '2045-04-11T10:00:00Z'
  const followUp = '2045-04-12'
  const args = { p_musteri: customerB, p_tarih: date, p_takip_tarihi: followUp, p_notlar: note }
  const save = (homes, overrides = {}) => advisor.rpc('gosterimleri_kaydet', { ...args, p_evler: homes, ...overrides })
  const showings = () => broker.from('gosterimler').select('id,takip_tarihi,ilgi,sonuc,teklif_tutari')
    .eq('notlar', note).order('ziyaret_sirasi')
  const tasks = () => broker.from('gorevler').select('id,baslik,portfoy_id').eq('musteri_id', customerB).eq('tarih', followUp)
  const previousFollowUp = success(await broker.from('musteriler').select('sonraki_takip').eq('id', customerB).single())
  try {
    assert.equal((await save([own, { ...outside, ilgi: 0 }])).error?.code, '23514')
    assert.equal((await save([own, outside], { p_musteri: customerA })).error?.code, '42501')
    assert.equal((await save([own, own])).error?.code, '22023')
    assert.equal((await save(Array(11).fill(outside))).error?.code, '22023')
    assert.deepEqual(success(await showings()), [])
    assert.deepEqual(success(await tasks()), [])
    const firstId = success(await save([own, outside]))
    const rows = success(await showings())
    assert.equal(rows.length, 2)
    assert.deepEqual(rows[0], { id: firstId, takip_tarihi: followUp, ilgi: 4, sonuc: 'begendi', teklif_tutari: null })
    assert.deepEqual(rows[1], { id: rows[1].id, takip_tarihi: null, ilgi: 2, sonuc: 'teklif_verdi', teklif_tutari: 1200000 })
    const reminders = success(await tasks())
    assert.equal(reminders.length, 1)
    assert.equal(reminders[0].baslik, 'Ofis Müşterisi – gösterim dönüşü (2 ev)')
    assert.equal(reminders[0].portfoy_id, property)
  } finally {
    for (const task of success(await tasks())) success(await broker.from('gorevler').delete().eq('id', task.id))
    success(await broker.from('gosterimler').delete().eq('notlar', note))
    success(await broker.from('musteriler').update(previousFollowUp).eq('id', customerB))
  }
})

test('raporda danışman yalnız kendi satırını görür, broker kazancına erişemez', async () => {
  const args = { p_bas: '2020-01-01T00:00:00+03', p_bit: '2020-01-02T00:00:00+03' }
  assert.ok((await anon.rpc('gosterim_raporu', args)).error)
  assert.ok((await anon.rpc('broker_kazanc_ozeti')).error)
  const rows = success(await advisor.rpc('gosterim_raporu', args))
  assert.deepEqual(rows.map(row => row.danisman_id), [advisorB])
  assert.equal(rows[0].ev_sayisi, 2001)
  assert.deepEqual(success(await advisor.rpc('gosterim_raporu', args).eq('danisman_id', advisorA)), [])
  assert.ok(success(await broker.rpc('gosterim_raporu', args)).some(row => row.danisman_id === advisorA && !row.ev_sayisi))
  for (const p_ofis of [true, false]) assert.deepEqual(success(await advisor.rpc('broker_kazanc_ozeti', { p_ofis })), [])
})
