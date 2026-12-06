import { expect, it } from 'vitest'
import { taskIcs } from '../../src/lib/task-calendar'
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
