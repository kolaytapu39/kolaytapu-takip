import { useCallback, type ReactNode } from 'react'
import { PagedList, ShowingRow } from './components'
import { officeCustomerShowingVisits } from './lib/api'
import { displayDate } from './lib/format'
import type { OfficeShowing } from './types'

export function ShowingVisitDetails({ rows, time, children }: { rows: OfficeShowing[]; time: string; children: ReactNode }) {
  const first = rows[0]
  return <details className="showing-visit">
    <summary className="record">
      <strong>{first.musteri?.ad_soyad ?? 'Müşteri'} · {rows.length} ev</strong>
      <time className="muted" dateTime={first.tarih}>{time}</time>
    </summary>
    {children}
  </details>
}

export function CustomerShowingHistory({ customerId }: { customerId: string }) {
  const load = useCallback((offset: number) => officeCustomerShowingVisits(customerId, offset), [customerId])
  return <PagedList load={load} empty="Bu müşteri için henüz gösterim kaydı yok." render={({ id, rows }) =>
    rows.length === 1 ? <ShowingRow key={id} showing={rows[0]} context="customer" /> :
      <li key={id}><ShowingVisitDetails rows={rows} time={displayDate(rows[0].tarih)}>
        <ul>{rows.map(row => <ShowingRow key={row.id} showing={row} context="customer" />)}</ul>
      </ShowingVisitDetails></li>
  } />
}
