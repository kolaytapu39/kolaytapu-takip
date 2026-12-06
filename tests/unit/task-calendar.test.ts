import { expect, it } from 'vitest'
import { taskCalendarLink, taskIcs } from '../../src/lib/task-calendar'
import type { Task } from '../../src/types'

const task: Task = {
  id: '00000000-0000-4000-8000-000000000041',
  danisman_id: '00000000-0000-4000-8000-000000000002',
  olusturan_id: null,
  baslik: 'Görüşme, satış',
  notlar: 'Not; ikinci satır\nHazırlık',
  tarih: '2026-12-31',
  saat: '23:45:00',
  hatirlat_dk: 15,
  hatirlatma_aktif: true,
  oncelik: 'normal',
  tamamlandi: false,
  tamamlanma_zamani: null,
  musteri_id: null,
  portfoy_id: null,
  hatirlatma_gonderildi: null,
  created_at: '2026-12-06T10:00:00Z',
  updated_at: '2026-12-06T10:00:00Z',
  gorev_atayan_adi: null,
  danisman: null,
  musteri: { ad_soyad: 'Çağla' },
  portfoy: null,
}
const now = new Date('2026-12-06T10:00:00Z')

it('saatli görevi İstanbul saat dilimi ve 30 dakika süreyle oluşturur', () => {
  const ics = taskIcs(task, now)
  expect(ics).toContain('BEGIN:VTIMEZONE\r\nTZID:Europe/Istanbul\r\n')
  expect(ics).toContain('TZOFFSETTO:+0300\r\n')
  expect(ics).toContain('UID:' + task.id + '@kolaytapu\r\n')
  expect(ics).toContain('DTSTART;TZID=Europe/Istanbul:20261231T234500\r\n')
  expect(ics).toContain('DTEND;TZID=Europe/Istanbul:20270101T001500\r\n')
  expect(ics).toContain('SUMMARY:Görüşme\\, satış\r\n')
  expect(ics).toContain('DESCRIPTION:Not\\; ikinci satır\\nHazırlık\\nÇağla\r\n')
})

it('VALARM için dakika, tam zamanında ve kapalı seçeneklerini ayırır', () => {
  expect(taskIcs(task, now)).toContain('BEGIN:VALARM\r\nACTION:DISPLAY\r\nTRIGGER:-PT15M\r\n')
  expect(taskIcs({ ...task, hatirlat_dk: 0 }, now)).toContain('TRIGGER:PT0M\r\n')
  expect(taskIcs({ ...task, hatirlatma_aktif: false }, now)).not.toContain('BEGIN:VALARM')
})

it('saatsiz görevi bitiş tarihi hariç tutulan bir tüm gün etkinliğine çevirir', () => {
  const ics = taskIcs({ ...task, saat: null }, now)
  expect(ics).toContain('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n')
  expect(ics).not.toMatch(/DT(?:START|END);TZID=/)
})

it('RFC 5545 takvim başlıklarını ve UTC zaman damgasını yazar', () => {
  const ics = taskIcs(task, now)
  expect(ics).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\nPRODID:[^\r\n]+\r\n/)
  expect(ics).toContain('\r\nMETHOD:PUBLISH\r\n')
  expect(ics).toContain('\r\nDTSTAMP:20261206T100000Z\r\n')
  expect(ics).toContain('TRIGGER:-PT15M\r\nDESCRIPTION:Görüşme\\, satış\r\nEND:VALARM\r\n')
  expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true)
})

it('CRLF kullanır ve UTF-8 satırlarını karakterleri bölmeden 75 oktette katlar', () => {
  const title = 'A'.repeat(66) + '🏠' + 'ŞİĞ_'.repeat(30)
  const ics = taskIcs({ ...task, baslik: title, notlar: 'İlk\r\nİkinci\rÜçüncü\nSon' }, now)
  expect(ics.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
  expect(ics).toContain('SUMMARY:' + 'A'.repeat(66) + '\r\n 🏠')
  for (const line of ics.split('\r\n')) {
    expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  }
  const unfolded = ics.replaceAll('\r\n ', '')
  expect(unfolded).toContain('SUMMARY:' + title + '\r\n')
  expect(unfolded).toContain('DESCRIPTION:İlk\\nİkinci\\nÜçüncü\\nSon\\nÇağla\r\n')
})


it('iPhone ve iPad için HTTPS adresini Safari şemasına dönüştürür', () => {
  const url = 'https://example.supabase.co/storage/v1/object/sign/takvim/gorev.ics?token=abc'
  expect(taskCalendarLink(url, { userAgent: 'Mozilla/5.0 (iPhone)', platform: 'iPhone', maxTouchPoints: 5 }))
    .toEqual({ href: 'x-safari-' + url, ios: true })
  expect(taskCalendarLink(url, { userAgent: 'Mozilla/5.0 (iPad)', platform: 'iPad', maxTouchPoints: 5 }))
    .toEqual({ href: 'x-safari-' + url, ios: true })
  expect(taskCalendarLink(url, { userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 5 }))
    .toEqual({ href: 'x-safari-' + url, ios: true })
  expect(taskCalendarLink(url, { userAgent: 'Mozilla/5.0 (Macintosh)', platform: 'MacIntel', maxTouchPoints: 0 }))
    .toEqual({ href: url, ios: false })
})
