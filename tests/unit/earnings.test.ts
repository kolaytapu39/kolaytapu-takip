import { expect, it } from 'vitest'
import { earningsByOperation, earningsChange, earningsMonths, earningsPeriods, expectedEarningsMonths } from '../../src/lib/earnings'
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
    ay: january, satis_adedi: 2, danisman_hakedis: 250, satis_hakedis: 100, kiralama_hakedis: 150, toplam_komisyon: 1000, ofis_payi: 750,
  }], period)
  expect(months.map(row => [row.ay, row.satis_adedi, row.danisman_hakedis])).toEqual([
    ['2025-12-01', 0, 0], ['2026-01-01', 2, 250], ['2026-02-01', 0, 0],
  ])
})

it('satış ve kiralama kazancını birden fazla ayda ayrı ayrı toplar', () => {
  const month = { satis_adedi: 1, toplam_komisyon: null, ofis_payi: null }
  const months = earningsMonths([
    { ...month, ay: '2026-01-01', danisman_hakedis: 600, satis_hakedis: 600, kiralama_hakedis: 0 },
    { ...month, ay: '2026-03-01', danisman_hakedis: 350, satis_hakedis: 0, kiralama_hakedis: 350 },
  ], { start: '2026-01-01', end: '2026-04-01' })
  expect(months[1]).toMatchObject({ satis_hakedis: 0, kiralama_hakedis: 0 })
  expect(earningsByOperation(months)).toEqual({ sales: 600, rentals: 350 })
})

it('artışı, azalışı ve sıfır tabanını hesaplar', () => {
  expect(earningsChange(150, 100)).toBe(50)
  expect(earningsChange(75, 100)).toBe(-25)
  expect(earningsChange(0, 100)).toBe(-100)
  expect(earningsChange(0, 0)).toBe(0)
  expect(earningsChange(50, 0)).toBeNull()
})

it('beklenen işlemlerin aylarını yıl geçişinde sıralar ve sıfır hakedişli işlemi gösterir', () => {
  const summary = [
    { ay: '2027-01-01', beklenen: 150, beklenen_ofis_payi: null, beklenen_adet: 2 },
    { ay: '2026-11-01', beklenen: 0, beklenen_ofis_payi: null, beklenen_adet: 0 },
    { ay: '2026-12-01', beklenen: 0, beklenen_ofis_payi: null, beklenen_adet: 1 },
  ]
  expect(expectedEarningsMonths(summary)).toEqual([summary[2], summary[0]])
})
