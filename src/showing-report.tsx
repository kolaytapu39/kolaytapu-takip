import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { workbook } from './broker-settings'
import { ChoiceGroup, Details, Field, Heading, Notice, SelectionSheet, useQuery, useSave } from './components'
import { showingReport } from './lib/api'
import { daysBetween, displayDate, displayTime, interestLevels, istanbulDay, money, outcomes, shiftDay, weekRange } from './lib/format'
import { periods, reportMatrix, reportRange } from './lib/showing-report'
import { groupShowingVisits } from './lib/showing-visit'
import { PropertyCover } from './property-card'
import type { DayRange, Profile, ReportHome } from './types'

const shortDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'Europe/Istanbul' })
const longDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'Europe/Istanbul' })
type Selection = { day?: string; person?: { id: string; name: string } }

export function ShowingReport({ profile, today }: { profile: Profile; today: string }) {
  const [period, setPeriod] = useState('week')
  const [offset, setOffset] = useState(0)
  const [start, setStart] = useState(weekRange(today).start)
  const [last, setLast] = useState(shiftDay(weekRange(today).end, -1))
  const [view, setView] = useState(() => matchMedia('(max-width: 600px)').matches ? 'list' : 'table')
  const custom = period === 'custom'
  const valid = !custom || (start && last && start <= last)
  const range = valid ? reportRange(period, today, offset, { start, end: last ? shiftDay(last, 1) : today }) : null
  function move(direction: number) {
    if (!custom) return setOffset(offset + direction)
    const next = reportRange(period, today, direction, { start, end: shiftDay(last, 1) })
    setStart(next.start)
    setLast(shiftDay(next.end, -1))
  }
  return <>
    <Heading title="Gösterim raporu" />
    <div className="panel form">
      <ChoiceGroup legend="Dönem" items={periods} segment selected={period} choose={value => {
        if (value === 'custom' && range) {
          setStart(range.start)
          setLast(shiftDay(range.end, -1))
        }
        setPeriod(value)
        setOffset(0)
      }} />
      {custom && <div className="fields">
        <Field type="date" label="Başlangıç" value={start} onChange={e => setStart(e.target.value)} />
        <Field type="date" label="Bitiş" value={last} onChange={e => setLast(e.target.value)} />
      </div>}
      {range ? <div className="expense-period">
        <button className="secondary" aria-label="Önceki dönem" onClick={() => move(-1)}>‹</button>
        <strong>{displayDate(range.start)} – {displayDate(shiftDay(range.end, -1))}</strong>
        <button className="secondary" aria-label="Sonraki dönem" onClick={() => move(1)}>›</button>
      </div> : <Notice error>Geçerli bir tarih aralığı seçin.</Notice>}
    </div>
    {range && <Results key={[profile.id, profile.rol, range.start, range.end].join('/')} {...range}
      advisor={profile.rol === 'broker' ? undefined : profile.id} view={view} choose={setView} />}
  </>
}

function Results({ start, end, advisor, view, choose }: DayRange & {
  advisor?: string; view: string; choose: (view: string) => void
}) {
  const load = useCallback(() => showingReport(start, end, advisor), [start, end, advisor])
  const { data, error } = useQuery(load)
  const [selection, select] = useState<Selection>()
  const save = useSave()
  if (!data) return <Notice error={!!error}>{error ?? 'Rapor yükleniyor…'}</Notice>
  const { homes, counts } = data
  const days = Array.from({ length: daysBetween(start, end) }, (_, i) => shiftDay(start, i))
  const { rows, totals, visits, total, peak, leader } = reportMatrix(counts)
  const customers = new Set(homes.map(row => row.musteri_id)).size
  const file = 'Gosterim_' + start + '_' + days.at(-1)

  async function download() {
    const blob = await workbook([
      { name: 'Gösterim raporu', file, headers: ['Tarih', ...rows.map(row => row.name), 'Toplam'],
        rows: [...days.map(day => [displayDate(day), ...rows.map(row => row.cells.get(day) ?? 0), totals.get(day) ?? 0]),
          ['Toplam', ...rows.map(row => row.total), total]] },
      { name: 'Gösterim detayları', file, headers: ['Tarih', 'Saat', 'Danışman', 'Müşteri adı', 'Portföy', 'KT no', 'İlgi', 'Sonuç'],
        rows: homes.map(h => [displayDate(istanbulDay(new Date(h.tarih))), displayTime(h.tarih), h.danisman_adi,
          h.musteri_adi, h.portfoy_baslik ?? h.disaridan_adres, h.portfoy_no, interestLevels[h.ilgi], outcomes[h.sonuc]]) },
    ])
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = file + '.xlsx'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 60000)
  }

  function cell(n: number, target: Selection) {
    const shade = n && target.person && target.day ? Math.round(245 * (peak - n) / Math.max(1, peak - 1)) : undefined
    return <button disabled={!n} className="report-cell" onClick={() => select(target)}
      style={shade === undefined ? undefined : { background: 'rgb(' + [shade, shade, shade].join(',') + ')', color: shade < 118 ? 'white' : 'black' }}>
      {n || '–'}
    </button>
  }
  return <>
    <section className="panel"><Details entries={[[ 'Toplam gösterim', total ], ['Ziyaret', visits],
      ['Farklı müşteri', customers], ['En aktif danışman', leader]]} /></section>
    <ChoiceGroup legend="Görünüm" segment items={{ table: 'Tablo', list: 'Liste' }} selected={view} choose={choose} />
    {!total && <Notice>Bu dönemde gösterim yok.</Notice>}
    {view === 'table' ? <div className="report-scroll">
      <table aria-label="Günlük gösterimler">
        <thead><tr><th>Danışman</th>{days.map(day => <th key={day}>{shortDate.format(new Date(day))}</th>)}<th>Toplam</th></tr></thead>
        <tbody>{rows.map(person => <tr key={person.id}><th scope="row">{person.name}</th>
          {days.map(day => <td key={day}>{cell(person.cells.get(day) ?? 0, { person, day })}</td>)}
          <td>{cell(person.total, { person })}</td></tr>)}</tbody>
        <tfoot><tr><th>Toplam</th>{days.map(day => <td key={day}>{cell(totals.get(day) ?? 0, { day })}</td>)}<td>{total}</td></tr></tfoot>
      </table>
    </div> : days.map(day => <section className="panel report-day" key={day}>
      <h2><button className="report-row" disabled={!totals.get(day)} onClick={() => select({ day })}>
        {longDate.format(new Date(day))}<span>{totals.get(day) ?? 0}</span></button></h2>
      {rows.map(person => <button key={person.id} className="report-row" disabled={!person.cells.has(day)}
        onClick={() => select({ person, day })}>{person.name}<strong>{person.cells.get(day) ?? '–'}</strong></button>)}
    </section>)}
    {!advisor && <button className="secondary" disabled={save.busy} onClick={() => void save.run(download)}>Excel’e aktar</button>}
    {save.error && <Notice error>Rapor indirilemedi. Lütfen tekrar deneyin.</Notice>}
    <ReportSheet selection={selection} homes={homes} close={() => select(undefined)} />
  </>
}

function ReportSheet({ selection, homes, close }: { selection?: Selection; homes: ReportHome[]; close: () => void }) {
  const { person, day } = selection ?? {}
  const selected = !selection ? [] : homes.filter(h => (!person || person.id === h.danisman_id) && (!day || istanbulDay(new Date(h.tarih)) === day))
  const title = [person?.name ?? 'Tüm danışmanlar', day ? longDate.format(new Date(day)) : 'Tüm dönem', selected.length + ' gösterim'].join(' · ')
  const visits = groupShowingVisits(selected)
  return <SelectionSheet title={title} open={!!selection} onClose={close}>
    <div className="selection-sheet-scroll report-visits">
      {visits.map(({ id, rows }, index) => {
        const first = rows[0]
        const date = istanbulDay(new Date(first.tarih))
        return <section key={id}>
          {!day && (!index || date !== istanbulDay(new Date(visits[index - 1].rows[0].tarih))) && <h3>{displayDate(date)}</h3>}
          <div className="report-visit">{displayTime(first.tarih)} · <Link className="underline" to={'/musteriler/' + first.musteri_id}>{first.musteri_adi}</Link>
            {!person && ' · ' + first.danisman_adi}</div>
          {rows.map(h => <div className="report-home" key={h.id}>
            <PropertyCover path={h.kapak_yolu} />
            <div className="selection-sheet-text">
              <strong>{h.portfoy_baslik ?? 'Liste dışı'}</strong>
              <small>{h.portfoy_no ? [h.portfoy_no, h.portfoy_fiyat === null ? 'Fiyat belirtilmemiş' : money(h.portfoy_fiyat)].join(' · ') : h.disaridan_adres}</small>
              <span>İlgi · {interestLevels[h.ilgi]} <span className="sale-badge">{outcomes[h.sonuc]}</span></span>
            </div>
          </div>)}
        </section>
      })}
    </div>
  </SelectionSheet>
}
