import { expect, it } from 'vitest'
import { earningsChange, earningsMonths, earningsPeriods } from '../../src/lib/earnings'
import { istanbulDay, monthRange } from '../../src/lib/format'

it('Son 12 ay aralığı mevcut ayı ve önceki 11 ayı kapsar', () => {
  expect(earningsPeriods(false, '2026-02-10')).toEqual({
    current: { start: '2025-03-01', end: '2026-03-01' },
    previous: { start: '2024-03-01', end: '2025-03-01' },
  })
})

it('Bu yıl ve karşılaştırma yılı tam takvim yıllarıdır', () => {
  expect(earningsPeriods(true, '2026-12-31')).toEqual({
    current: { start: '2026-01-01', end: '2027-01-01' },
    previous: { start: '2025-01-01', end: '2026-01-01' },
  })
})

it('İstanbul yıl geçişinde ay sırasını ve boş ayları korur', () => {
  const december = monthRange(istanbulDay(new Date('2025-12-31T20:59:59Z'))).start
  const january = monthRange(istanbulDay(new Date('2025-12-31T21:00:00Z'))).start
  const period = { start: december, end: '2026-03-01' }
  const months = earningsMonths([{
    ay: january, satis_adedi: 2, danisman_hakedis: 250, toplam_komisyon: 1000, ofis_payi: 750,
  }], period)
  expect(months.map(row => [row.ay, row.satis_adedi, row.danisman_hakedis])).toEqual([
    ['2025-12-01', 0, 0], ['2026-01-01', 2, 250], ['2026-02-01', 0, 0],
  ])
})

it('artışı, azalışı ve sıfır tabanını hesaplar', () => {
  expect(earningsChange(150, 100)).toBe(50)
  expect(earningsChange(75, 100)).toBe(-25)
  expect(earningsChange(0, 100)).toBe(-100)
  expect(earningsChange(0, 0)).toBe(0)
  expect(earningsChange(50, 0)).toBeNull()
})
