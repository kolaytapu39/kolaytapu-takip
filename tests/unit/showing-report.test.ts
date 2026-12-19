import { expect, it } from 'vitest'
import { istanbulMidnight } from '../../src/lib/format'
import { reportMatrix, reportRange } from '../../src/lib/showing-report'
import { groupShowingVisits } from '../../src/lib/showing-visit'

const custom = { start: '2025-12-31', end: '2026-01-03' }
it('İstanbul haftası pazartesi başlar, pazar gecesini içerir', () => {
  const range = reportRange('week', '2026-01-04', 0, custom)
  expect(range).toEqual({ start: '2025-12-29', end: '2026-01-05' })
  expect(istanbulMidnight(range.end)).toBe('2026-01-04T21:00:00.000Z')
  expect(reportRange('week', range.start, 1, custom).start).toBe(range.end)
})
it('ay, yıl ve özel dönem geçişlerinde sınırları korur', () => {
  expect(reportRange('month', '2025-12-31', 1, custom)).toEqual({ start: '2026-01-01', end: '2026-02-01' })
  expect(reportRange('month', '2024-03-31', -1, custom)).toEqual({ start: '2024-02-01', end: '2024-03-01' })
  expect(reportRange('rolling', '2026-01-01', 0, custom)).toEqual({ start: '2025-12-03', end: '2026-01-02' })
  expect(reportRange('custom', '2026-01-01', -1, custom)).toEqual({ start: '2025-12-28', end: '2025-12-31' })
})
it('aynı danışman, müşteri ve saatte iki ev tek ziyarettir', () => {
  const home = { id: '1', musteri_id: 'a', danisman_id: 'b', tarih: '2026-01-01T09:30:00Z' }
  const visits = groupShowingVisits([home, { ...home, id: '2' }, { ...home, id: '3', musteri_id: 'c' },
    { ...home, id: '4', danisman_id: 'd' }, { ...home, id: '5', tarih: '2026-01-01T09:31:00Z' }])
  expect(visits.map(v => v.rows.length)).toEqual([2, 1, 1, 1])
  const report = reportMatrix([
    { gun: '2026-01-01', danisman_id: 'b', danisman_adi: 'B', ev_sayisi: 2, ziyaret_sayisi: 1 },
    { gun: null, danisman_id: 'd', danisman_adi: 'D', ev_sayisi: 0, ziyaret_sayisi: 0 },
  ])
  expect(report.rows.map(row => row.total)).toEqual([2, 0])
  expect(report).toMatchObject({ total: 2, visits: 1, leader: 'B' })
})
