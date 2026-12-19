import type { DayRange, ReportCount } from '../types'
import { daysBetween, monthRange, shiftDay, weekRange } from './format'

export const periods = { week: 'Bu hafta', month: 'Bu ay', rolling: 'Son 30 gün', custom: 'Özel' }

// Bitiş günü aralığa dahil değildir.
export function reportRange(period: string, today: string, offset: number, custom: DayRange) {
  if (period === 'week') return weekRange(today, offset)
  if (period === 'month') return monthRange(today, offset)
  const range = period === 'rolling' ? { start: shiftDay(today, -29), end: shiftDay(today, 1) } : custom
  const delta = daysBetween(range.start, range.end) * offset
  return { start: shiftDay(range.start, delta), end: shiftDay(range.end, delta) }
}

export function reportMatrix(counts: ReportCount[]) {
  const people = new Map<string, { id: string; name: string; total: number; cells: Map<string, number> }>()
  const totals = new Map<string, number>()
  let visits = 0
  let total = 0
  let peak = 0
  for (const row of counts) {
    const { gun, danisman_id: id, ev_sayisi: n } = row
    const person = people.get(id) ?? { id, name: row.danisman_adi, total: 0, cells: new Map<string, number>() }
    people.set(id, person)
    if (!gun) continue
    person.cells.set(gun, n)
    person.total += n
    totals.set(gun, (totals.get(gun) ?? 0) + n)
    visits += row.ziyaret_sayisi
    total += n
    peak = Math.max(peak, n)
  }
  const rows = [...people.values()]
  const best = Math.max(0, ...rows.map(row => row.total))
  const leader = best ? rows.filter(row => row.total === best).map(row => row.name).join(', ') : '–'
  return { rows, totals, visits, total, peak, leader }
}
