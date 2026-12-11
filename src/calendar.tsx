import { ShowingVisitDetails } from './showing-history'
import { groupShowingVisits } from './lib/showing-visit'
import { useCallback, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router-dom'
import { Field, Notice, showingPath, useQuery } from './components'
import * as api from './lib/api'
import { day, displayTime, listingTitle, money, outcomes, presentationOutcomes, shiftDay, weekRange, monthRange } from './lib/format'
import { Icon } from './icon'
import { PropertyCover } from './property-card'
import type { CalendarPresentation, OfficeShowing } from './types'

const views = { gun: 'Gün', hafta: 'Hafta', ay: 'Ay' }
type View = keyof typeof views

const fullDate = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' })
const shortDate = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', day: 'numeric', month: 'long' })
const monthLabel = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', month: 'long', year: 'numeric' })
const weekday = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', weekday: 'short' })
const dateValue = (date: string) => new Date(date + 'T00:00:00Z')

function validDate(value: string | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const parsed = dateValue(value)
  return Number.isFinite(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value
}

export function CalendarPage({ advisorId }: { advisorId: string }) {
  const [params, setParams] = useSearchParams()
  const [selectedAdvisors, setSelectedAdvisors] = useState<string[]>([])
  const touch = useRef<{ x: number; y: number } | null>(null)
  const today = day()
  const requestedDate = params.get('gun')
  const date = validDate(requestedDate) ? requestedDate : today
  const requestedView = params.get('gorunum')
  const view: View = requestedView === 'hafta' || requestedView === 'ay' ? requestedView : 'gun'
  const advisorIds = selectedAdvisors
  const onlyMine = advisorIds.length === 1 && advisorIds[0] === advisorId
  const weekStart = weekRange(date).start
  const monthStart = monthRange(date, 0).start
  const start = view === 'hafta' ? weekStart : monthStart
  const end = view === 'hafta' ? shiftDay(weekStart, 7) : monthRange(date, 1).start
  const title = view === 'gun' ? fullDate.format(dateValue(date)) : view === 'ay' ? monthLabel.format(dateValue(date))
    : shortDate.formatRange(dateValue(weekStart), dateValue(shiftDay(weekStart, 6)))

  if (requestedDate !== date || requestedView !== view) {
    return <Navigate replace to={{ search: '?' + new URLSearchParams({ gun: date, gorunum: view }) }} />
  }

  function navigate(nextDate: string, nextView = view) {
    if (!validDate(nextDate) || (requestedDate === nextDate && requestedView === nextView)) return
    setParams({ gun: nextDate, gorunum: nextView })
  }

  function move(offset: number) {
    navigate(view === 'ay' ? monthRange(date, offset).start : shiftDay(date, offset * (view === 'hafta' ? 7 : 1)))
  }

  return <div className="calendar" onTouchStart={event => {
    if (view !== 'gun' || event.touches.length !== 1 || (event.target as Element).closest('input, button, summary')) {
      touch.current = null
      return
    }
    const { clientX: x, clientY: y } = event.touches[0]
    touch.current = { x, y }
  }} onTouchCancel={() => { touch.current = null }} onTouchEnd={event => {
    const origin = touch.current
    touch.current = null
    if (!origin || event.touches.length) return
    const { clientX, clientY } = event.changedTouches[0]
    const x = clientX - origin.x
    if (Math.abs(x) >= 65 && Math.abs(x) > 1.5 * Math.abs(clientY - origin.y)) move(x < 0 ? 1 : -1)
  }}>
    <header className="calendar-header">
      <div className="page-heading"><div><p className="muted" aria-live="polite">{title}</p><h1>Takvim</h1></div>
        <div className="flex gap-2">
          <button className="secondary icon-button" type="button" aria-label={'Önceki ' + views[view].toLocaleLowerCase('tr-TR')}
            onClick={() => move(-1)}><Icon path="m15 6-6 6 6 6" /></button>
          <button className="secondary icon-button" type="button" aria-label={'Sonraki ' + views[view].toLocaleLowerCase('tr-TR')}
            onClick={() => move(1)}><Icon path="m9 6 6 6-6 6" /></button>
        </div>
      </div>
      <div className="calendar-views" role="group" aria-label="Takvim görünümü">
        {(Object.keys(views) as View[]).map(item => <button key={item} type="button" aria-pressed={view === item}
          onClick={() => navigate(date, item)}>{views[item]}</button>)}
      </div>
      <div className="calendar-tools">
        <button className="secondary" type="button" onClick={() => navigate(shiftDay(today, -1), 'gun')}>Dün</button>
        <button className="secondary" type="button" onClick={() => navigate(today, 'gun')}>Bugün</button>
        <Field label="Tarih seç" type="date" value={date} onChange={event => navigate(event.target.value)} />
        <button className="secondary selection-button" type="button" aria-pressed={onlyMine}
          onClick={() => setSelectedAdvisors(onlyMine ? [] : [advisorId])}>Sadece benim</button>
        <AdvisorFilter selected={selectedAdvisors} change={setSelectedAdvisors} />
      </div>
    </header>
    {view === 'gun' ? <CalendarDay key={date + advisorIds.join(',')} date={date} advisorIds={advisorIds} />
      : <CalendarGrid key={[view, start, ...advisorIds].join(',')} start={start} end={end} selected={date}
        today={today} month={view === 'ay'} advisorIds={advisorIds} choose={value => navigate(value, 'gun')} />}
  </div>
}

function AdvisorFilter({ selected, change }: { selected: string[]; change: (ids: string[]) => void }) {
  const { data, error } = useQuery(api.advisors)
  return <details className="calendar-filter">
    <summary className="secondary">Danışmanlar{selected.length > 0 && ' (' + selected.length + ')'}</summary>
    <div className="panel calendar-filter-options">
      {error ? <Notice error>{error}</Notice> : !data ? <Notice>Danışmanlar yükleniyor…</Notice> : data.length === 0
        ? <Notice>Danışman bulunamadı.</Notice> : <fieldset>
          <legend>Danışmana göre filtrele</legend>
          <button className="text-button" type="button" disabled={selected.length === 0} onClick={() => change([])}>Tüm danışmanlar</button>
          {data.map(advisor => <label key={advisor.id}>
            <input type="checkbox" checked={selected.includes(advisor.id)} onChange={event =>
              change(event.target.checked ? [...selected, advisor.id] : selected.filter(id => id !== advisor.id))
            } />{advisor.ad_soyad}
          </label>)}
        </fieldset>}
    </div>
  </details>
}

function CalendarDay({ date, advisorIds }: { date: string; advisorIds: string[] }) {
  const { data, error } = useQuery(useCallback(() => Promise.all([api.calendarDay(date, advisorIds), api.expectedDeals(date, shiftDay(date, 1), advisorIds)]), [date, advisorIds]))
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Takvim yükleniyor…'}</Notice>
  const [{ showings, presentations }, deals] = data
  const groups = new Map<string, { name: string; rows: OfficeShowing[] }>()
  for (const row of showings) {
    const group = groups.get(row.danisman_id) ?? { name: row.danisman?.ad_soyad ?? 'Danışman', rows: [] }
    group.rows.push(row)
    groups.set(row.danisman_id, group)
  }
  const summary = [
    ['Gösterim', showings.length],
    ['Farklı müşteri', new Set(showings.map(row => row.musteri_id)).size],
    ['Farklı portföy', new Set(showings.flatMap(row => row.portfoy_id ? [row.portfoy_id] : [])).size],
    ['Teklif', showings.filter(row => row.sonuc === 'teklif_verdi').length],
    ['Kat karşılığı sunum', presentations.length],
  ] as const
  return <>
    <dl className="panel calendar-summary" aria-label="Gün özeti">
      {summary.map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}</dd></div>)}
    </dl>
    {deals.length > 0 && <section className="panel">
      <h2>Beklenen işlemler</h2>
      <CalendarRows rows={deals} render={row => <Link className="calendar-showing" to={'/satislar/' + row.id}>
        <strong>{row.islem_tipi === 'satis' ? 'Tapu' : 'Kira sözleşmesi'} · {row.portfoy_no} · {row.danisman_adi}</strong>
      </Link>} />
    </section>}
    {groups.size === 0 ? <Notice>Bu gün için gösterim kaydı yok.</Notice> : <div className="calendar-groups">
      {[...groups].sort(([, a], [, b]) => a.name.localeCompare(b.name, 'tr-TR')).map(([id, group]) => <section className="panel" key={id}>
        <h2>{group.name} <span className="calendar-badge">{group.rows.length}</span></h2>
        <CalendarRows rows={groupShowingVisits(group.rows)} render={({ rows }) => rows.length === 1
          ? <ShowingRow row={rows[0]} /> : <ShowingVisitDetails rows={rows} time={displayTime(rows[0].tarih)}>
            <ul className="calendar-rows">{rows.map(row => <li key={row.id}><ShowingRow row={row} /></li>)}</ul>
          </ShowingVisitDetails>} />
      </section>)}
    </div>}
    {presentations.length > 0 && <section className="panel calendar-presentations">
      <h2>Kat karşılığı sunumları <span className="calendar-badge">{presentations.length}</span></h2>
      <CalendarRows rows={presentations} render={row => <PresentationRow row={row} />} />
    </section>}
  </>
}

function CalendarRows<T extends { id: string }>({ rows, render }: { rows: T[]; render: (row: T) => ReactNode }) {
  const [limit, setLimit] = useState(api.pageSize)
  return <>
    <ul className="calendar-rows">{rows.slice(0, limit).map(row => <li key={row.id}>{render(row)}</li>)}</ul>
    {rows.length > limit && <button className="secondary" type="button" onClick={() => setLimit(limit + api.pageSize)}>Daha fazla yükle</button>}
  </>
}

function ShowingRow({ row }: { row: OfficeShowing }) {
  const note = row.notlar?.split(/\r?\n/, 1)[0]
  return <Link className="calendar-showing" to={showingPath(row)}>
    <span className="calendar-row-heading"><time dateTime={row.tarih}>{displayTime(row.tarih)}</time><strong>{row.musteri?.ad_soyad ?? 'Müşteri'}</strong></span>
    {row.portfoy ? <span className="calendar-property">
      <PropertyCover path={row.portfoy.kapak_yolu} />
      <span><strong>{listingTitle(row.portfoy.baslik)}</strong>{row.portfoy.mahalle && <span className="muted block">{row.portfoy.mahalle}</span>}</span>
    </span> : <span>{row.disaridan_adres || 'Portföy bilgisi yok'}</span>}
    <span className="calendar-row-meta">
      <span className="calendar-interest" aria-label={'İlgi ' + row.ilgi + '/5'}>
        {row.ilgi}/5 ilgi
      </span>
      <span className="calendar-badge">{outcomes[row.sonuc]}</span>
      {row.teklif_tutari !== null && <strong>{money(row.teklif_tutari)}</strong>}
    </span>
    {note && <span className="muted truncate">{note}</span>}
  </Link>
}

function PresentationRow({ row }: { row: CalendarPresentation }) {
  return <div className="calendar-presentation">
    <strong>{[row.mahalle, row.ada && 'Ada ' + row.ada, row.parsel && 'Parsel ' + row.parsel].filter(Boolean).join(' · ')} → {row.muteahhit_adi}</strong>
    <span className="muted">{row.danisman_adi}</span>
    <span className="calendar-badge">{presentationOutcomes[row.sonuc]}</span>
  </div>
}

function CalendarGrid({ start, end, selected, today, month, advisorIds, choose }: {
  start: string; end: string; selected: string; today: string; month: boolean; advisorIds: string[]; choose: (date: string) => void
}) {
  const { data, error } = useQuery(useCallback(() => Promise.all([api.calendarCounts(start, end, advisorIds, !month), api.expectedDeals(start, end, advisorIds)]), [start, end, advisorIds, month]))
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Takvim yükleniyor…'}</Notice>
  const [counts, deals] = data
  const dealDays = new Set(deals.map(row => row.beklenen_tarih))
  const gridStart = weekRange(start).start
  const lastWeek = weekRange(shiftDay(end, -1)).start
  const gridEnd = shiftDay(lastWeek, 7)
  const peak = Math.max(1, ...Array.from(counts.values(), entry => entry.count))
  const cells = []
  for (let date = gridStart; date < gridEnd; date = shiftDay(date, 1)) {
    if (date < start || date >= end) {
      cells.push(<span key={date} aria-hidden="true" />)
      continue
    }
    const entry = counts.get(date)
    const count = entry?.count ?? 0
    const cellDate = date
    const heat = month && count > 0 ? 20 + 80 * count / peak : 0
    cells.push(<button key={date} type="button" className="calendar-cell" aria-current={date === today ? 'date' : undefined}
      aria-pressed={date === selected} onClick={() => choose(cellDate)}
      style={heat ? { backgroundColor: 'color-mix(in srgb, #FFD400 ' + heat + '%, white)' } : undefined}>
      <span className="sr-only">{fullDate.format(dateValue(date))}</span>
      <strong aria-hidden="true">{Number(date.slice(-2))}</strong>
      <span>{count}<span className="sr-only"> gösterim</span></span>
      {dealDays.has(date) && <span className="calendar-deal-marker"><span className="sr-only">Beklenen işlem</span></span>}
      {entry && entry.advisors.length > 0 && <span className="calendar-initials">
        {entry.advisors.map(({ id, name }) => <span key={id} title={name} className="calendar-badge">
          <span className="sr-only">{name}</span><span aria-hidden="true">{name.trim().split(/\s+/).map(word => word[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR')}</span>
        </span>)}
      </span>}
    </button>)
  }
  return <div className="calendar-grid" aria-label={month ? 'Aylık gösterimler' : 'Haftalık gösterimler'}>
    {Array.from({ length: 7 }, (_, index) => <span key={index} className="calendar-weekday">
      {weekday.format(dateValue(shiftDay(gridStart, index)))}
    </span>)}
    {cells}
  </div>
}

export function CalendarTodayCard() {
  const today = day()
  const { data, error } = useQuery(useCallback(() => api.calendarRecentCounts(today), [today]))
  return <Link className="panel calendar-today-card" to={'/takvim?gun=' + today + '&gorunum=gun'}>
    <span>{data ? 'Dün: ' + data.yesterday + ' gösterim · Bugün: ' + data.today + ' gösterim'
      : error ?? 'Takvim özeti yükleniyor…'}</span>
    <strong>→ Takvim</strong>
  </Link>
}
