import type { OfficeShowing } from '../types'

export const maxVisitHomes = 10

export function saveShowingLabel(count: number) {
  return count > 1 ? count + ' gösterimi kaydet' : 'Gösterimi kaydet'
}

export function groupShowingVisits(rows: OfficeShowing[]) {
  const visits = new Map<string, { id: string; rows: OfficeShowing[] }>()
  for (const row of rows) {
    const key = JSON.stringify([row.musteri_id, row.danisman_id, row.tarih])
    const visit = visits.get(key)
    if (visit) visit.rows.push(row)
    else visits.set(key, { id: row.id, rows: [row] })
  }
  return [...visits.values()]
}
