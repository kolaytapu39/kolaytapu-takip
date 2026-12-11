import type { DayRange, EarningsMonth, ExpectedEarningsMonth } from '../types'
import { day, monthRange } from './format'

export function earningsPeriods(calendarYear: boolean, today = day()) {
  const anchor = calendarYear ? today.slice(0, 4) + '-01-01' : today
  const offset = calendarYear ? 0 : -11
  const start = monthRange(anchor, offset).start
  return {
    current: { start, end: monthRange(anchor, offset + 11).end },
    previous: { start: monthRange(anchor, offset - 12).start, end: start },
  }
}

export function earningsMonths(rows: EarningsMonth[], period: DayRange) {
  const byMonth = new Map(rows.map(row => [row.ay, row]))
  const months: EarningsMonth[] = []
  for (let offset = 0; ; offset++) {
    const ay = monthRange(period.start, offset).start
    if (ay >= period.end) return months
    months.push(byMonth.get(ay) ?? { ay, satis_adedi: 0, danisman_hakedis: 0, ofis_payi: null, toplam_komisyon: null, satis_hakedis: 0, kiralama_hakedis: 0 })
  }
}

export function earningsByOperation(rows: EarningsMonth[]) {
  return rows.reduce(({ sales, rentals }, row) => ({
    sales: sales + row.satis_hakedis,
    rentals: rentals + row.kiralama_hakedis,
  }), { sales: 0, rentals: 0 })
}

export function earningsChange(current: number, previous: number) {
  return previous === 0 ? (current === 0 ? 0 : null) : (current - previous) / previous * 100
}

export function expectedEarningsMonths(rows: ExpectedEarningsMonth[]) {
  return rows.filter(row => row.beklenen_adet > 0).sort((a, b) => a.ay.localeCompare(b.ay))
}
