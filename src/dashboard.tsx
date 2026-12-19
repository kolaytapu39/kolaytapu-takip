import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from './lib/api'
import { Details, errorMessage, Field, Heading, Notice, PagedList, Select, showingPath, useQuery } from './components'
import { day, daysBetween, displayDate, istanbulDay, listingTitle, money, monthRange, shiftDay, weekRange } from './lib/format'
import { PropertyCover } from './property-card'
import type { DayRange, PropertyWithListing } from './types'

type Performance = Awaited<ReturnType<typeof api.performance>>
const integer = new Intl.NumberFormat('tr-TR')
const interest = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 })

function metrics(data: Performance, advisor?: string) {
  const scoped = <T extends { danisman_id: string }>(rows: T[]) => advisor ? rows.filter(row => row.danisman_id === advisor) : rows
  const showings = scoped(data.showings)
  const sales = scoped(data.sales)
  return {
    showings: showings.length,
    customers: scoped(data.customers).length,
    offers: showings.filter(row => row.sonuc === 'teklif_verdi').length,
    sales: sales.filter(row => row.islem_tipi === 'satis').length,
    rentals: sales.filter(row => row.islem_tipi === 'kiralama').length,
    turnover: sales.reduce((sum, row) => sum + row.tutar, 0),
    commissions: sales.reduce((sum, row) => sum + (row.toplam_komisyon ?? 0), 0),
    office: sales.reduce((sum, row) => sum + (row.ofis_payi ?? 0), 0),
    earnings: sales.reduce((sum, row) => sum + row.danisman_hakedis, 0),
    presentations: scoped(data.presentations).length,
    lastShowing: showings.reduce((last, row) => row.tarih > last ? row.tarih : last, ''),
  }
}

const showings = { key: 'showings', label: 'Gösterim', format: integer.format } as const
const customers = { key: 'customers', label: 'Yeni müşteri', format: integer.format } as const
const offers = { key: 'offers', label: 'Teklif', format: integer.format } as const
const sales = { key: 'sales', label: 'Satış adedi', format: integer.format } as const
const rentals = { key: 'rentals', label: 'Kiralama adedi', format: integer.format } as const
const turnover = { key: 'turnover', label: 'Ciro', format: money } as const
const commissions = { key: 'commissions', label: 'Toplam komisyon', format: money } as const
const office = { key: 'office', label: 'Ofis payı', format: money } as const
const earnings = { key: 'earnings', label: 'Hakediş', format: money } as const
const presentations = { key: 'presentations', label: 'Kat karşılığı sunum', format: integer.format } as const

const dashboardMetrics = [showings, customers, offers, sales, rentals, turnover, commissions, office, presentations]
const advisorMetrics = [showings, customers, offers, sales, rentals, turnover, commissions, earnings, presentations]

export function MyPerformance({ advisor }: { advisor: string }) {
  const load = useCallback(() => api.performance(monthRange(), advisor), [advisor])
  const { data, error } = useQuery(load)
  const values = data && metrics(data)
  return <section className="panel"><h2>Bu ay performansım</h2>
    {values ? <Details entries={[showings, customers, offers, sales, rentals, { ...earnings, label: 'Kazancınız' }].map(item => [item.label, item.format(values[item.key])])} /> :
      <Notice error={Boolean(error)}>{error ?? 'Performans yükleniyor…'}</Notice>}
  </section>
}

const periods = { week: 'Bu hafta', month: 'Bu ay', lastMonth: 'Geçen ay', custom: 'Özel' }
type Period = keyof typeof periods

function ranges(period: Period, today: string, from: string, through: string): [DayRange, DayRange] | null {
  if (period === 'month') return [monthRange(today), monthRange(today, -1)]
  if (period === 'lastMonth') return [monthRange(today, -1), monthRange(today, -2)]
  if (period === 'week') {
    return [weekRange(today), weekRange(today, -1)]
  }
  if (!from || !through || through < from) return null
  const end = shiftDay(through, 1)
  return [{ start: from, end }, { start: shiftDay(from, -daysBetween(from, end)), end: from }]
}

export function Dashboard() {
  const today = day()
  const { data: errorCount } = useQuery(api.recentSystemErrorCount)
  const [period, setPeriod] = useState<Period>('week')
  const [from, setFrom] = useState(today)
  const [through, setThrough] = useState(today)
  const range = ranges(period, today, from, through)
  const loadProperties = useCallback(() => api.dashboardProperties(today), [today])
  const { data: properties, error: propertyError } = useQuery(loadProperties)
  const { data: advisors, error: advisorError } = useQuery(api.advisors)
  const loadOverdue = useCallback((offset: number) => api.customers({ status: 'aktif', overdue: 'overdue' }, offset), [])

  return <>
    <Heading title="Pano" />
    {Boolean(errorCount) && <section className="panel">
      <h2>Sistem hataları</h2>
      <p>Son 7 günde {errorCount} hata kaydedildi. <Link to="/sistem-hatalari">Kayıtları aç</Link></p>
    </section>}
    <div className="filters">
      <Select label="Dönem" options={periods} value={period} onChange={event => setPeriod(event.target.value as Period)} />
      {period === 'custom' && <>
        <Field label="Başlangıç tarihi" type="date" value={from} onChange={event => setFrom(event.target.value)} />
        <Field label="Bitiş tarihi" type="date" min={from || undefined} value={through} onChange={event => setThrough(event.target.value)} />
      </>}
    </div>
    {advisorError && <Notice error>{advisorError}</Notice>}
    {propertyError && <Notice error>{propertyError}</Notice>}
    {range ? <DashboardPeriod key={JSON.stringify(range)} currentRange={range[0]} previousRange={range[1]} advisors={advisors}
      properties={properties?.properties} /> : <Notice error>Geçerli bir tarih aralığı seçin.</Notice>}
    <RecentShowings advisors={advisors} />
    <section><h2>Takibi geciken müşteriler</h2>
      <PagedList load={loadOverdue} empty="Takibi geciken aktif müşteri yok." render={row =>
        <li key={row.id}><Link className="record record-link follow-up" to={'/musteriler/' + row.id}>
          <strong>{row.ad_soyad}</strong>
          <span>{advisors?.find(advisor => advisor.id === row.danisman_id)?.ad_soyad ?? 'Danışman'} · {daysBetween(row.sonraki_takip!, today)} gün gecikti</span>
        </Link></li>
      } />
    </section>
    <section><h2>Son 30 gündür gezdirilmeyen aktif portföyler{properties ? ' (' + properties.unvisited.length + ')' : ''}</h2>
      {properties ? <UnvisitedProperties properties={properties.unvisited} /> :
        !propertyError && <Notice>Portföyler yükleniyor…</Notice>}
    </section>
  </>
}

type Advisor = { id: string; ad_soyad: string }

function DashboardPeriod({ currentRange, previousRange, advisors, properties }: {
  currentRange: DayRange; previousRange: DayRange; advisors?: Advisor[]; properties?: PropertyWithListing[]
}) {
  const { start, end } = currentRange
  const { start: previousStart, end: previousEnd } = previousRange
  const load = useCallback(() => Promise.all([
    api.performance({ start, end }),
    api.performance({ start: previousStart, end: previousEnd }),
  ]), [start, end, previousStart, previousEnd])
  const { data, error } = useQuery(load)
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Dönem verileri yükleniyor…'}</Notice>
  const [current, previous] = data
  const values = metrics(current)
  const prior = metrics(previous)
  return <>
    <p className="muted">{rangeLabel(currentRange)} · Önceki dönem {rangeLabel(previousRange)}</p>
    <div className="dashboard-kpis">{dashboardMetrics.map(item => {
      const delta = values[item.key] - prior[item.key]
      return <div className="panel" key={item.key}>
        <span>{item.label}</span><strong>{item.format(values[item.key])}</strong>
        {item.key === "showings" && <Link className="inline-flex min-h-11 items-center underline" to="/raporlar/gosterim">Raporu aç</Link>}
        <span className="muted" aria-label={'Önceki döneme göre ' + (delta > 0 ? 'artış ' : delta < 0 ? 'azalış ' : 'değişim yok ') + item.format(Math.abs(delta))}>
          {delta > 0 ? '↑ ' : delta < 0 ? '↓ ' : ''}{item.format(Math.abs(delta))}
        </span>
      </div>
    })}</div>
    <ShowingChart range={currentRange} rows={current.showings} />
    <section><h2>Danışman performansı</h2>
      {advisors ? <AdvisorPerformance advisors={advisors} data={current} /> : <Notice>Danışman listesi bekleniyor.</Notice>}
    </section>
    <section><h2>En çok gezdirilen portföyler</h2>
      {properties ? <PopularProperties properties={properties} showings={current.showings} /> : <Notice>Portföy listesi bekleniyor.</Notice>}
    </section>

  </>
}

function RecentShowings({ advisors }: { advisors?: Advisor[] }) {
  const [state, setState] = useState<{ rows?: Awaited<ReturnType<typeof api.recentShowings>>; error?: string }>({})
  useEffect(() => {
    let active = true
    function refresh() {
      api.recentShowings().then(rows => {
        if (active) setState({ rows })
      }, failure => {
        if (active) setState({ error: errorMessage(failure) })
      })
    }
    refresh()
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, 60_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [])
  const { rows, error } = state
  return <section><h2>Son 20 gösterim</h2>
    {!rows ? <Notice error={Boolean(error)}>{error ?? 'Gösterimler yükleniyor…'}</Notice> :
      rows.length ? <ul className="record-list">{rows.map(row =>
        <li key={row.id}><Link className="record record-link" to={showingPath(row)}>
          <strong>{row.portfoy ? listingTitle(row.portfoy.baslik) : row.disaridan_adres ?? 'Ofis dışı gösterim'}</strong>
          <span>{row.musteri?.ad_soyad} · {advisors?.find(advisor => advisor.id === row.danisman_id)?.ad_soyad ?? 'Danışman'}</span>
          <time dateTime={row.tarih}>{displayDate(row.tarih)}</time>
        </Link></li>,
      )}</ul> : <Notice>Gösterim kaydı yok.</Notice>}
  </section>
}

function rangeLabel(range: DayRange) {
  return displayDate(range.start) + ' – ' + displayDate(shiftDay(range.end, -1))
}

function AdvisorPerformance({ advisors, data }: { advisors: Advisor[]; data: Performance }) {
  type SortKey = typeof advisorMetrics[number]['key'] | 'name' | 'lastShowing'
  const [sort, setSort] = useState<{ key: SortKey; ascending: boolean }>({ key: 'showings', ascending: false })
  const columns = [{ key: 'name', label: 'Danışman' }, ...advisorMetrics, { key: 'lastShowing', label: 'Son gösterim' }] as const
  const rows = advisors.map(advisor => ({ id: advisor.id, name: advisor.ad_soyad, ...metrics(data, advisor.id) }))
  rows.sort((a, b) => {
    const left = a[sort.key]
    const right = b[sort.key]
    const comparison = typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'tr')
    return (sort.ascending ? comparison : -comparison) || a.name.localeCompare(b.name, 'tr')
  })
  function choose(key: SortKey) {
    setSort({ key, ascending: key === sort.key ? !sort.ascending : key === 'name' })
  }
  if (!rows.length) return <Notice>Danışman bulunamadı.</Notice>
  return <>
    <div className="dashboard-table">
      <table>
        <thead><tr>{columns.map(column => <th key={column.key} scope="col" aria-sort={
          sort.key === column.key ? (sort.ascending ? 'ascending' : 'descending') : 'none'
        }><button type="button" onClick={() => choose(column.key)}>{column.label} {sort.key === column.key && (sort.ascending ? '↑' : '↓')}</button></th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}>
          <th scope="row">{row.name}</th>
          {advisorMetrics.map(item => <td key={item.key}>{item.format(row[item.key])}</td>)}
          <td>{row.lastShowing ? displayDate(row.lastShowing) : '—'}</td>
        </tr>)}</tbody>
      </table>
    </div>
    <div className="dashboard-advisors form">
      <div className="fields">
        <Select label="Sırala" options={Object.fromEntries(columns.map(column => [column.key, column.label]))}
          value={sort.key} onChange={event => choose(event.target.value as SortKey)} />
        <button className="secondary self-end" type="button" onClick={() => choose(sort.key)}>{sort.ascending ? 'Artan ↑' : 'Azalan ↓'}</button>
      </div>
      {rows.map(row => <article className="panel" key={row.id}><h3>{row.name}</h3>
        <Details entries={[
          ...advisorMetrics.map((item): [string, string] => [item.label, item.format(row[item.key])]),
          ['Son gösterim', row.lastShowing ? displayDate(row.lastShowing) : '—'],
        ]} />
      </article>)}
    </div>
  </>
}

function ShowingChart({ range, rows }: { range: DayRange; rows: Performance['showings'] }) {
  const daily = new Map<string, number>()
  for (const row of rows) {
    const date = istanbulDay(new Date(row.tarih))
    daily.set(date, (daily.get(date) ?? 0) + 1)
  }
  const days = daysBetween(range.start, range.end)
  const max = Math.max(1, ...daily.values())
  return <section className="panel"><h2>Günlük gösterimler</h2>
    {!rows.length ? <Notice>Bu dönemde gösterim kaydı yok.</Notice> :
      <div className="dashboard-chart" tabIndex={0} aria-label="Günlük gösterim grafiği">
        <svg width={days * 46} height="140" role="img" aria-label="Günlere göre gösterim sayısı">
          {Array.from({ length: days }, (_, index) => {
            const date = shiftDay(range.start, index)
            const count = daily.get(date) ?? 0
            const x = index * 46
            const height = count / max * 90
            return <g key={date}>
              <title>{displayDate(date)} · {count} gösterim</title>
              <rect x={x + 9} y={112 - height} width="28" height={height || 1} fill="#FFD400" />
              <text x={x + 23} y={107 - height} textAnchor="middle">{count}</text>
              <text x={x + 23} y="130" textAnchor="middle">{date.slice(5).split('-').reverse().join('.')}</text>
            </g>
          })}
        </svg>
      </div>}
  </section>
}

function PopularProperties({ properties, showings }: { properties: PropertyWithListing[]; showings: Performance['showings'] }) {
  const visits = new Map<string, { count: number; total: number }>()
  for (const row of showings) {
    if (!row.portfoy_id) continue
    const value = visits.get(row.portfoy_id) ?? { count: 0, total: 0 }
    value.count++
    value.total += row.ilgi
    visits.set(row.portfoy_id, value)
  }
  const byId = new Map(properties.map(row => [row.id, row]))
  const top = [...visits].filter(([id]) => byId.has(id)).sort(([, a], [, b]) => b.count - a.count).slice(0, 10)
  return top.length ? <ul className="record-list">{top.map(([id, visit]) =>
    <PropertyRow key={id} property={byId.get(id)!} summary={visit.count + ' gösterim · Ortalama ilgi ' + interest.format(visit.total / visit.count) + '/5'} />,
  )}</ul> : <Notice>Bu dönemde portföy gösterimi yok.</Notice>
}

function UnvisitedProperties({ properties }: { properties: PropertyWithListing[] }) {
  const load = useCallback(async (offset: number) => {
    const end = offset + api.pageSize
    return { items: properties.slice(offset, end), next: end < properties.length ? end : null }
  }, [properties])
  return <PagedList load={load} empty="Tüm aktif portföyler son 30 günde gezdirildi veya aktif portföy yok."
    render={row => <PropertyRow key={row.id} property={row} summary={row.mahalle ?? ''} />} />
}

function PropertyRow({ property, summary }: { property: PropertyWithListing; summary: string }) {
  return <li><Link className="record record-link sale-property" to={'/portfoyler/' + property.id}>
    <PropertyCover path={property.sahibinden_ilanlar?.kapak_yolu} />
    <span><strong>{listingTitle(property.baslik)}</strong><span className="muted block">{summary}</span></span>
  </Link></li>
}
