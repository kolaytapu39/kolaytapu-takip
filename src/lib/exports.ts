import { advisors, advisorSaleExportRows, checkBrokerAccess, exportRecords } from './api'
import {
  categories, customerOperations, customerStatuses, interests, listingTitle, localDateTime, outcomes,
  phoneMask, presentationOutcomes, propertyOperations, propertyStatuses, saleFinancialLabels, saleOperations, saleStatuses, sources,
} from './format'
import { expenseCategories } from './office-expenses'
import type { ExportCell, ExportRecords, ExportSheet } from '../types'

export const exportNames = {
  customers: ['Müşteriler', 'Musteriler'],
  showings: ['Gösterimler', 'Gosterimler'],
  properties: ['Portföyler', 'Portfoyler'],
  sales: ['Satışlar', 'Satislar'],
  corrections: ['Satış düzeltmeleri', 'SatisDuzeltmeleri'],
  plots: ['Kat karşılığı arsalar', 'KatKarsiligi_Arsalar'],
  contractors: ['Kat karşılığı müteahhitler', 'KatKarsiligi_Muteahhitler'],
  presentations: ['Kat karşılığı sunumlar', 'KatKarsiligi_Sunumlar'],
  tasks: ['Görevler', 'Gorevler'],
  expenses: ['Giderler', 'Giderler'],
  recurringExpenses: ['Düzenli ödemeler', 'DuzenliOdemeler'],
}
export type ExportKind = keyof typeof exportNames

type Columns<T> = (advisor: (id: string | null) => string | null) => [string, (row: T) => ExportCell][]

function date(value: string | null) {
  if (!value) return null
  const [day, time] = (value.includes('T') ? localDateTime(new Date(value)) : value).split('T')
  return day.split('-').reverse().join('.') + (time ? ' ' + time : '')
}

const phone = (value: string | null) => value ? phoneMask(value) : null
const dealStatuses: Record<string, string> = { aktif: 'Aktif', pasif: 'Pasif', gorusmede: 'Görüşmede', anlasildi: 'Anlaşıldı' }

const columns: { [K in ExportKind]: Columns<ExportRecords[K][number]> } = {
  expenses: () => [
    ['Gider ID', r => r.id], ['Ay', r => date(r.ay)], ['Tarih', r => date(r.tarih)], ['Ad', r => r.ad],
    ['Kategori', r => expenseCategories[r.kategori]], ['Tutar (TL)', r => r.tutar],
    ['Tahmini', r => r.tahmini ? 'Evet' : 'Hayır'], ['Ödendi', r => r.odendi ? 'Evet' : 'Hayır'],
    ['Ödeme tarihi', r => date(r.odeme_tarihi)], ['Düzenli ödeme ID', r => r.kalem_id], ['Notlar', r => r.notlar],
  ],
  recurringExpenses: () => [
    ['Düzenli ödeme ID', r => r.id], ['Ad', r => r.ad], ['Kategori', r => expenseCategories[r.kategori]],
    ['Tutar (TL)', r => r.tutar], ['Değişken tutar', r => r.degisken_tutar ? 'Evet' : 'Hayır'],
    ['Ödeme günü', r => r.odeme_gunu], ['Başlangıç ayı', r => date(r.baslangic_ayi)],
    ['Bitiş ayı', r => date(r.bitis_ayi)], ['Aktif', r => r.aktif ? 'Evet' : 'Hayır'], ['Notlar', r => r.notlar],
  ],
  tasks: () => [
    ['Görev ID', r => r.id], ['Başlık', r => r.baslik], ['Tarih', r => date(r.tarih)], ['Saat', r => r.saat?.slice(0, 5) ?? null],
    ['Danışman', r => r.danisman?.ad_soyad ?? null], ['Atayan', r => r.gorev_atayan_adi],
    ['Öncelik', r => r.oncelik === 'yuksek' ? 'Yüksek' : 'Normal'], ['Durum', r => r.tamamlandi ? 'Tamamlandı' : 'Açık'],
    ['Tamamlanma zamanı', r => date(r.tamamlanma_zamani)], ['Hatırlatma (dk önce)', r => r.hatirlatma_aktif ? r.hatirlat_dk : null],
    ['Müşteri', r => r.musteri?.ad_soyad ?? null], ['Portföy no', r => r.portfoy?.portfoy_no ?? null],
    ['Portföy', r => r.portfoy && listingTitle(r.portfoy.baslik)], ['Notlar', r => r.notlar],
  ],
  customers: advisor => [
    ['Müşteri ID', r => r.id], ['Ad soyad', r => r.ad_soyad], ['Telefon', r => phone(r.telefon)],
    ['Kaynak', r => r.kaynak && (sources[r.kaynak] ?? r.kaynak)], ['Aradığı', r => r.aradigi && categories[r.aradigi]],
    ['İşlem tipi', r => r.islem_tipi && customerOperations[r.islem_tipi]], ['En düşük bütçe (TL)', r => r.butce_min],
    ['En yüksek bütçe (TL)', r => r.butce_max], ['Bölge tercihi', r => r.bolge_tercihi], ['Oda tercihi', r => r.oda_tercihi],
    ['Sıcaklık', r => r.sicaklik && interests[r.sicaklik]], ['Durum', r => customerStatuses[r.durum]],
    ['Sonraki takip', r => date(r.sonraki_takip)], ['Danışman', r => advisor(r.danisman_id)],
    ['Kayıt tarihi', r => date(r.created_at)], ['Notlar', r => r.notlar],
  ],
  showings: advisor => [
    ['Gösterim ID', r => r.id], ['Tarih ve saat', r => date(r.tarih)], ['Portföy no', r => r.portfoy?.portfoy_no ?? null],
    ['Portföy', r => r.portfoy && listingTitle(r.portfoy.baslik)], ['Ofis dışı adres', r => r.disaridan_adres],
    ['Müşteri ID', r => r.musteri_id], ['Müşteri', r => r.musteri?.ad_soyad ?? null], ['Danışman', r => advisor(r.danisman_id)],
    ['İlgi (1–5)', r => r.ilgi], ['Sonuç', r => outcomes[r.sonuc]], ['Teklif tutarı (TL)', r => r.teklif_tutari],
    ['Takip tarihi', r => date(r.takip_tarihi)], ['Müşteri yorumu', r => r.musteri_yorumu], ['Notlar', r => r.notlar],
  ],
  properties: advisor => [
    ['Portföy no', r => r.portfoy_no], ['Başlık', r => listingTitle(r.baslik)], ['Kategori', r => categories[r.kategori]],
    ['İşlem tipi', r => propertyOperations[r.islem_tipi]], ['Mahalle', r => r.mahalle], ['Adres', r => r.adres], ['Ada / parsel', r => r.ada_parsel],
    ['Fiyat (TL)', r => r.fiyat], ['Alan (m²)', r => r.m2], ['Oda sayısı', r => r.oda_sayisi], ['İlan bağlantısı', r => r.ilan_linki],
    ['Mal sahibi', r => r.mal_sahibi_ad], ['Mal sahibi telefonu', r => phone(r.mal_sahibi_tel)],
    ['Danışman', r => advisor(r.sorumlu_id) ?? r.sahibinden_ilanlar?.danisman_adi ?? null],
    ['Durum', r => propertyStatuses[r.durum]], ['Kayıt tarihi', r => date(r.created_at)], ['Notlar', r => r.notlar],
  ],
  sales: advisor => [
    ['Satış ID', r => r.id], ['Portföy no', r => r.portfoy?.portfoy_no ?? null], ['Portföy', r => r.portfoy && listingTitle(r.portfoy.baslik)],
    ['Müşteri ID', r => r.musteri_id], ['Alıcı / kiracı', r => r.musteri?.ad_soyad ?? null], ['Danışman', r => advisor(r.danisman_id)],
    ['İşlem tipi', r => saleOperations[r.islem_tipi]], ['Tutar (TL)', r => r.tutar],
    ['Alıcı komisyonu (TL)', r => r.alici_komisyon], ['Satıcı komisyonu (TL)', r => r.satici_komisyon],
    ['Danışman payı (%)', r => r.danisman_payi_yuzde], ['Toplam komisyon (TL)', r => r.toplam_komisyon],
    ['Danışman hakedişi (TL)', r => r.danisman_hakedis], ['Ofis payı (TL)', r => r.ofis_payi], ['Durum', r => saleStatuses[r.durum]],
    ['Kapora tarihi', r => date(r.kapora_tarihi)], ['Tapu tarihi', r => date(r.tapu_tarihi)],
    ['Tamamlanma tarihi', r => date(r.tamamlanma_tarihi)], ['Kayıt tarihi', r => date(r.created_at)], ['Notlar', r => r.notlar],
  ],
  corrections: advisor => [
    ['Düzeltme ID', r => r.id], ['Satış ID', r => r.satis_id], ['Tarih ve saat', r => date(r.created_at)],
    ['Düzelten', r => advisor(r.duzelten_id) ?? r.duzelten_id], ['Alan', r => saleFinancialLabels[r.alan]],
    ['Eski değer', r => r.eski_deger], ['Yeni değer', r => r.yeni_deger], ['Gerekçe', r => r.gerekce],
  ],
  plots: advisor => [
    ['Arsa ID', r => r.id], ['Mahalle', r => r.mahalle], ['Ada', r => r.ada], ['Parsel', r => r.parsel], ['Arsa alanı (m²)', r => r.arsa_m2],
    ['İmar durumu', r => r.imar_durumu], ['Kat adedi', r => r.kat_adedi], ['Emsal', r => r.emsal], ['TAKS', r => r.taks],
    ['Taban oturumu (m²)', r => r.taban_oturumu_m2], ['Normal kat (m²)', r => r.normal_kat_m2], ['Toplam inşaat alanı (m²)', r => r.toplam_insaat_m2],
    ['İşlem türü', r => r.islem_turu === 'satilik' ? 'Satılık' : 'Kat karşılığı'],
    ['Satış fiyatı (TL)', r => r.fiyat], ['İstenen oran ve talepler', r => r.talep_metni], ['Arsa sahibi', r => r.sahip_ad], ['Arsa sahibi telefonu', r => phone(r.sahip_tel)],
    ['Önceki talepler', r => r.talepler], ['Kaynak', r => r.kaynak], ['Durum', r => dealStatuses[r.durum]],
    ['Danışman', r => advisor(r.danisman_id)], ['Kayıt tarihi', r => date(r.created_at)], ['Notlar', r => r.notlar],
  ],
  contractors: advisor => [
    ['Müteahhit ID', r => r.id], ['Ad soyad', r => r.ad_soyad], ['Firma', r => r.firma], ['Telefon', r => phone(r.telefon)],
    ['Aranan bölgeler', r => r.aranan_bolgeler], ['En küçük alan (m²)', r => r.min_m2], ['En büyük alan (m²)', r => r.max_m2],
    ['En yüksek sahip oranı (%)', r => r.max_sahibe_oran], ['Kat tercihi', r => r.tercih_kat_adedi],
    ['Talepler', r => r.talepler], ['Kaynak', r => r.kaynak], ['Durum', r => dealStatuses[r.durum]],
    ['Danışman', r => advisor(r.danisman_id)], ['Kayıt tarihi', r => date(r.created_at)], ['Notlar', r => r.notlar],
  ],
  presentations: advisor => [
    ['Sunum ID', r => r.id], ['Tarih', r => date(r.tarih)], ['Arsa ID', r => r.arsa_id], ['Mahalle', r => r.mahalle],
    ['Ada', r => r.ada], ['Parsel', r => r.parsel],
    ['Arsa işlem türü', r => r.islem_turu === 'satilik' ? 'Satılık' : 'Kat karşılığı'],
    ['Arsa satış fiyatı (TL)', r => r.fiyat], ['Arsa talepleri', r => r.talep_metni], ['Müteahhit ID', r => r.muteahhit_id], ['Müteahhit', r => r.muteahhit_adi],
    ['Firma', r => r.firma], ['Danışman', r => advisor(r.danisman_id)], ['Sonuç', r => presentationOutcomes[r.sonuc]],
    ['Teklif oranı (%)', r => r.teklif_oran], ['Kayıt tarihi', r => date(r.created_at)], ['Notlar', r => r.notlar],
  ],
}

export async function getExportSheets(kinds: ExportKind[]): Promise<ExportSheet[]> {
  await checkBrokerAccess()
  const profiles = await advisors()
  const names = new Map(profiles.map(row => [row.id, row.ad_soyad]))
  async function sheet<K extends ExportKind>(kind: K): Promise<ExportSheet> {
    const rows = await exportRecords[kind]() as ExportRecords[K]
    const fields = columns[kind](id => id ? names.get(id) ?? null : null)
    const [name, file] = exportNames[kind]
    return {
      name, file,
      headers: fields.map(([label]) => label),
      rows: rows.map((row: ExportRecords[K][number]) => fields.map(([, read]) => read(row))),
    }
  }
  return Promise.all(kinds.map(sheet))
}

export async function getAdvisorSaleExport(): Promise<ExportSheet> {
  const rows = await advisorSaleExportRows()
  return {
    name: 'Satış ve kiralama',
    file: 'Satis_ve_Kiralama',
    headers: ['Portföy', 'Alıcı / kiracı', 'İşlem tipi', 'Tutar (TL)', 'Kazancınız (TL)', 'Durum', 'Tamamlanma tarihi'],
    rows: rows.map(row => [
      listingTitle(row.portfoy_baslik), row.musteri_adi, saleOperations[row.islem_tipi], row.tutar, row.danisman_hakedis,
      row.islem_tipi === 'kiralama' && row.durum === 'tapu_bekleniyor' ? 'Sözleşme bekleniyor' : saleStatuses[row.durum],
      date(row.tamamlanma_tarihi),
    ]),
  }
}

function csvCell(value: ExportCell) {
  if (value == null) return ''
  if (typeof value === 'number') return String(value).replace('.', ',')
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function csvBlob(sheet: ExportSheet) {
  return new Blob(['\uFEFF', [sheet.headers, ...sheet.rows].map(row => row.map(csvCell).join(';')).join('\r\n')],
    { type: 'text/csv;charset=utf-8' })
}
