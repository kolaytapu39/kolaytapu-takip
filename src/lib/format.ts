const zone = 'Europe/Istanbul'
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const dateFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: zone, dateStyle: 'medium' })
const weekdayDateFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: zone, dateStyle: 'full' })
const dateTimeFormat = new Intl.DateTimeFormat('tr-TR', { timeZone: zone, dateStyle: 'medium', timeStyle: 'short' })
const currency = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 })

export function istanbulDay(value = new Date()) {
  return dayFormat.format(value)
}

export function shiftDay(date: string, offset: number) {
  const value = new Date(date + 'T12:00:00Z')
  value.setUTCDate(value.getUTCDate() + offset)
  return value.toISOString().slice(0, 10)
}

export function day(offset = 0) {
  return shiftDay(istanbulDay(), offset)
}

export function displayWeekdayDate(date: string) {
  return weekdayDateFormat.format(new Date(date + 'T12:00:00Z'))
}

export function istanbulMidnight(date: string) {
  const utc = Date.parse(date + 'T00:00:00Z')
  const local = Date.parse(localDateTime(new Date(utc)) + ':00Z')
  return new Date(utc - (local - utc)).toISOString()
}

export function displayTime(value: string) {
  return timeFormat.format(new Date(value))
}

export function localDateTime(value = new Date()) {
  return dayFormat.format(value) + 'T' + timeFormat.format(value)
}

export function displayDate(value: string) {
  return value.includes('T') ? dateTimeFormat.format(new Date(value)) : dateFormat.format(new Date(value + 'T12:00:00+03:00'))
}

export const money = (value: number) => currency.format(value)
export const searchable = (value: string) => value.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replaceAll('ı', 'i').trim()

export function phoneDigits(value: string) {
  const digits = value.replace(/\D/g, '')
  if (value.trimStart().startsWith('+')) {
    return /^905\d{9}$/.test(digits) ? digits.slice(2) : '+' + digits
  }
  return digits.replace(/^(0|90(?=5|$))/, '')
}

export function phoneMask(value: string) {
  if (value.trimStart().startsWith('+')) return '+' + value.replace(/\D/g, '')
  const digits = phoneDigits(value)
  const groups = [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6, 8), digits.slice(8)].filter(Boolean)
  return groups.length ? ['0', ...groups].join(' ') : value.replace(/\D/g, '').slice(0, 1)
}

export function requiredPhone(value: string) {
  const phone = phoneDigits(value)
  if (!/^(5\d{9}|\+[1-9]\d{7,14})$/.test(phone)) {
    throw new Error('Telefonu 05XX XXX XX XX veya + ile başlayan uluslararası biçimde girin.')
  }
  return phone
}

export function phoneLinkNumber(phone: string) {
  return phone.startsWith('+') ? phone : '+90' + phone
}

export function whatsappNumber(phone: string) {
  return phoneLinkNumber(phone).slice(1)
}

export const categories = { konut: 'Konut', ticari: 'Ticari', arsa: 'Arsa', tarla: 'Tarla' }
export const propertyOperations = { satilik: 'Satılık', kiralik: 'Kiralık' }
export const customerOperations = { satin_alma: 'Satın alma', kiralama: 'Kiralama' }
export const propertyStatuses = { aktif: 'Aktif', opsiyonlu: 'Opsiyonlu', satildi: 'Satıldı', kiralandi: 'Kiralandı', pasif: 'Pasif' }
export const customerStatuses = { aktif: 'Aktif', kazanildi: 'Kazanıldı', kaybedildi: 'Kaybedildi' }
export const interests = { sicak: 'Sıcak', ilik: 'Ilık', soguk: 'Soğuk' }
export const outcomes = { dusunuyor: 'Düşünüyor', begendi: 'Beğendi', begenmedi: 'Beğenmedi', tekrar_gezecek: 'Tekrar gezecek', teklif_verdi: 'Teklif verdi' }
export const sources: Record<string, string> = { sahibinden: 'Sahibinden', emlakjet: 'Emlakjet', hepsiemlak: 'Hepsiemlak', instagram: 'Instagram', referans: 'Referans', ofis: 'Ofis', tabela: 'Tabela', diger: 'Diğer' }

export function listingTitle(title: string) {
  return title.replace(/^\s*kolaytapu(?:['’]dan)?(?:\s*[-–—:]\s*|\s+)/i, '').trim() || title
}

export const presentationOutcomes = { sunuldu: 'Sunuldu', ilgilendi: 'İlgilendi', teklif_verdi: 'Teklif verdi', reddetti: 'Reddetti', anlasildi: 'Anlaşıldı' }

export const saleStatuses = { onay_bekliyor: 'Onay bekliyor', onaylandi: 'Beklenen', tamamlandi: 'Tahsil edildi', iptal: 'İptal' }
export const saleFinancialLabels = {
  tutar: 'Tutar',
  alici_komisyon: 'Alıcı komisyonu',
  satici_komisyon: 'Satıcı komisyonu',
  danisman_payi_yuzde: 'Danışman payı',
}
export const saleOperations = { satis: 'Satış', kiralama: 'Kiralama' }

export function monthRange(date = day(), offset = 0) {
  const start = new Date(date.slice(0, 7) + '-01T12:00:00Z')
  start.setUTCMonth(start.getUTCMonth() + offset)
  const first = start.toISOString().slice(0, 10)
  start.setUTCMonth(start.getUTCMonth() + 1)
  return { start: first, end: start.toISOString().slice(0, 10) }
}

export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / 86_400_000
}

export function weekRange(date: string, offset = 0) {
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay()
  const start = shiftDay(date, 7 * offset - (weekday + 6) % 7)
  return { start, end: shiftDay(start, 7) }
}

export function quickTaskTime(text: string) {
  return text.match(/(?<![\d:])(?:[01]\d|2[0-3]):[0-5]\d(?![\d:])/)?.[0] ?? null
}
export const interestLevels: Record<number, string> = { 1: 'Yok', 2: 'Az', 3: 'Orta', 4: 'İyi', 5: 'Çok' }
