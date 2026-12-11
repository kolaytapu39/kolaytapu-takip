import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChoiceGroup, Details, Heading, Notice, PagedList, Select, useQuery } from './components'
import * as api from './lib/api'
import { earningsByOperation, earningsChange, earningsMonths, earningsPeriods, expectedEarningsMonths } from './lib/earnings'
import { day, money, monthRange, shiftDay, saleOperations } from './lib/format'
import { advisorEarnings, SaleBadge, SaleCorrectionHistory, saleTitle } from './sales'
import type { Profile } from './types'

const shortMonths = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
const monthFormatter = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' })
const monthName = (date: string) => monthFormatter.format(new Date(date + 'T12:00:00Z'))
const totalEarnings = (summary: Awaited<ReturnType<typeof api.earningsSummary>>) =>
  summary.months.reduce((sum, row) => sum + row.danisman_hakedis, 0)

const loadThisMonth = () => api.earningsSummary(monthRange())

export function EarningsMenuCard() {
  const { data, error } = useQuery(loadThisMonth)
  return <Link className="panel record-link earnings-menu" to="/kazanclarim">
    <strong>Kazançlarım{data && ' · Bu ay ' + money(totalEarnings(data))}</strong>
    {data ? data.pending > 0 && <span>Onay bekleyen {data.pending}</span>
      : <span className="muted">{error ?? 'Kazanç özeti yükleniyor…'}</span>}
  </Link>
}

export function Earnings({ profile }: { profile: Profile }) {
  const [period, setPeriod] = useState('rolling')
  const [advisor, setAdvisor] = useState('')
  const broker = profile.rol === 'broker'
  return <>
    <Heading title="Kazançlarım" />
    {broker && <EarningsAdvisor advisor={advisor} setAdvisor={setAdvisor} />}
    <ChoiceGroup legend="Dönem" segment items={{ rolling: 'Son 12 ay', year: 'Bu yıl' }} selected={period} choose={setPeriod} />
    <EarningsPeriod key={JSON.stringify([period, advisor])} calendarYear={period === 'year'} advisor={advisor}
      broker={broker} />
    <ExpectedEarnings key={'expected:' + advisor} advisor={advisor} broker={broker} />
    <PendingSales key={'pending:' + advisor} advisor={advisor} broker={broker} />
  </>
}

function EarningsAdvisor({ advisor, setAdvisor }: { advisor: string; setAdvisor: (value: string) => void }) {
  const { data, error } = useQuery(api.advisors)
  return <>
    <Select label="Danışman" value={advisor} onChange={event => setAdvisor(event.target.value)}
      options={{ '': 'Tümü', ...Object.fromEntries((data ?? []).map(row => [row.id, row.ad_soyad])) }} />
    {!data && <Notice error={Boolean(error)}>{error ?? 'Danışmanlar yükleniyor…'}</Notice>}
  </>
}

function EarningsPeriod({ calendarYear, advisor, broker }: { calendarYear: boolean; advisor: string; broker: boolean }) {
  const today = day()
  const [selected, select] = useState(() => monthRange(today).start)
  const load = useCallback(async () => {
    const ranges = earningsPeriods(calendarYear, today)
    const [current, previous] = await Promise.all([
      api.earningsSummary(ranges.current, advisor || undefined), api.earningsSummary(ranges.previous, advisor || undefined),
    ])
    return { current, previous, months: earningsMonths(current.months, ranges.current) }
  }, [advisor, calendarYear, today])
  const { data, error } = useQuery(load)
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Kazançlar yükleniyor…'}</Notice>
  const total = totalEarnings(data.current)
  const breakdown = earningsByOperation(data.current.months)
  const change = earningsChange(total, totalEarnings(data.previous))
  const max = Math.max(...data.months.map(row => row.danisman_hakedis))
  const peak = max > 0 ? data.months.find(row => row.danisman_hakedis === max)?.ay : undefined
  return <>
    <section className="panel earnings-summary">
      <h2>Kazanılan</h2>
      <strong className="earnings-total">{money(total)}</strong>
      <p>Satıştan {money(breakdown.sales)} · Kiralamadan {money(breakdown.rentals)}</p>
      <p className="earnings-change" data-direction={change === null ? 'none' : Math.sign(change)}>
        {change === null ? 'Önceki dönemde kazanç yok' :
          <>{change > 0 ? '↑ ' : change < 0 ? '↓ ' : ''}{(Math.abs(change) / 100).toLocaleString('tr-TR', { style: 'percent', maximumFractionDigits: 1 })} önceki döneme göre</>}
      </p>
      {broker && <p>Ofis payı <strong>{money(data.current.months.reduce((sum, row) => sum + (row.ofis_payi ?? 0), 0))}</strong></p>}
      <div className="earnings-chart" aria-label="Aylık kazanç grafiği" role="group">
        {data.months.map(row => <button key={row.ay} type="button" aria-pressed={row.ay === selected}
          aria-controls="monthly-sales" aria-label={monthName(row.ay) + ' · ' + money(row.danisman_hakedis)} onClick={() => select(row.ay)}>
          <span className="earnings-bar-track" aria-hidden="true"><span className="earnings-bar" data-peak={row.ay === peak}
            style={{ height: (max ? row.danisman_hakedis / max * 100 : 0) + '%' }} /></span>
          <span>{shortMonths[Number(row.ay.slice(5, 7)) - 1]}</span>
        </button>)}
      </div>
      <table className="sr-only">
        <caption>Aylık kazanç verileri</caption>
        <thead><tr><th scope="col">Ay</th><th scope="col">İşlem adedi</th><th scope="col">Kazanç</th></tr></thead>
        <tbody>{data.months.map(row => <tr key={row.ay}><th scope="row">{monthName(row.ay)}</th>
          <td>{row.satis_adedi}</td><td>{money(row.danisman_hakedis)}</td></tr>)}</tbody>
      </table>
    </section>
    <section>
      <h2>Aylık kazançlar</h2>
      <div className="menu-group">
        {[...data.months].reverse().map(row => <button type="button" className="menu-row" key={row.ay}
          aria-expanded={row.ay === selected} aria-controls={row.ay === selected ? 'monthly-sales' : undefined}
          onClick={() => select(row.ay)}>
          <span>{monthName(row.ay)}<small className="muted">{row.satis_adedi} işlem</small>
            <small className="muted">Satış {money(row.satis_hakedis)} · Kiralama {money(row.kiralama_hakedis)}</small></span>
          <strong>{money(row.danisman_hakedis)}</strong>
        </button>)}
      </div>
    </section>
    <MonthlySales key={selected} month={selected} advisor={advisor} broker={broker} />
  </>
}

function MonthlySales({ month, advisor, broker }: { month: string; advisor: string; broker: boolean }) {
  const load = useCallback((offset: number) => api.sales({ completed: monthRange(month), advisor }, offset, broker), [advisor, month, broker])
  return <section id="monthly-sales">
    <h2>{monthName(month)} satış ve kiralama işlemleri</h2>
    <PagedList load={load} empty="Bu ay tamamlanan işlem yok." render={sale => <li key={sale.id} className="record">
      <Link to={'/satislar/' + sale.id}><strong>{saleTitle(sale)}</strong></Link>
      <SaleBadge sale={sale} />
      {'toplam_komisyon' in sale ? <Details entries={[
        ['İşlem', saleOperations[sale.islem_tipi]], ['Toplam komisyon', money(sale.toplam_komisyon)],
        ['Danışman payı', '%' + sale.danisman_payi_yuzde.toLocaleString('tr-TR')], ['Hakediş', money(sale.danisman_hakedis)],
      ]} /> : <p>{saleOperations[sale.islem_tipi]} · {advisorEarnings(sale.danisman_hakedis, sale.durum)}</p>}
      {(broker || ('duzeltildi' in sale && sale.duzeltildi)) && <SaleCorrectionHistory id={sale.id} broker={broker} />}
    </li>} />
  </section>
}

export function PendingSales({ advisor = '', queue = false, broker }: { advisor?: string; queue?: boolean; broker: boolean }) {
  const load = useCallback((offset: number) => api.sales({ pending: true, advisor }, offset, broker), [advisor, broker])
  return <section>
    {queue ? <Heading title="Onay bekleyenler" /> : <h2>Onay bekleyen</h2>}
    {queue && <p>Onay bekleyen satış ve kiralama işlemleri</p>}
    <PagedList load={load} empty="Onay bekleyen işlem yok." render={sale => <li key={sale.id}>
      <Link className="record record-link" to={(queue ? '/onay-bekleyenler/' : '/satislar/') + sale.id}>
        <strong>{saleTitle(sale)}</strong>
        <span>{saleOperations[sale.islem_tipi]} · <SaleBadge sale={sale} /></span>
        <span>{'toplam_komisyon' in sale ? 'Tahmini hakediş ' + money(sale.danisman_hakedis)
          : advisorEarnings(sale.danisman_hakedis, sale.durum)}</span>
      </Link>
    </li>} />
  </section>
}

function ExpectedEarnings({ advisor, broker }: { advisor: string; broker: boolean }) {
  const { data, error } = useQuery(useCallback(() => api.earningsSummary(undefined, advisor || undefined), [advisor]))
  const months = expectedEarningsMonths(data?.months ?? [])
  const load = useCallback((offset: number) => api.sales({ expected: {}, advisor }, offset, broker), [advisor, broker])
  return <section className="panel form">
    <h2>Beklenen</h2>
    {data ? months.length > 0 && <ul className="menu-group">
      {months.map(row => <li key={row.ay} className="menu-row">
        <span>{monthName(row.ay)} · {money(row.beklenen)} bekleniyor
          {broker && <small className="muted">Ofis payı {money(row.beklenen_ofis_payi ?? 0)}</small>}
        </span>
      </li>)}
    </ul> : <Notice error={Boolean(error)}>{error ?? 'Beklenen kazanç yükleniyor…'}</Notice>}
    <PagedList load={load} empty="Beklenen işlem yok." render={sale => <li key={sale.id}>
      <Link className="record record-link" to={'/satislar/' + sale.id}>
        <strong>{saleTitle(sale)}</strong><SaleBadge sale={sale} />
        <span>{advisorEarnings(sale.danisman_hakedis, sale.durum)}</span>
      </Link>
    </li>} />
  </section>
}

export function Collections({ today }: { today: string }) {
  const due = useCallback((offset: number) => api.sales({ expected: { end: shiftDay(today, 1) } }, offset, true), [today])
  const upcoming = useCallback((offset: number) => api.sales({ expected: { after: today } }, offset, true), [today])
  const { data: advisors, error } = useQuery(api.advisors)
  return <>
    <Heading title="Tahsilat bekleyenler" />
    {error && <Notice error>{error}</Notice>}
    {[{ title: 'Bugün ve gecikenler', load: due }, { title: 'Yaklaşanlar', load: upcoming }].map(({ title, load }) =>
      <section key={title}>
        <h2>{title}</h2>
        <PagedList key={today} load={load} empty="İşlem yok." render={sale => <li key={sale.id}>
          <Link className="record record-link" to={'/tahsilat-bekleyenler/' + sale.id}>
            <strong>{saleTitle(sale)}</strong>
            <span>{saleOperations[sale.islem_tipi]} · {'danisman_id' in sale ? advisors?.find(row => row.id === sale.danisman_id)?.ad_soyad ?? 'Danışman' : 'Danışman'}</span>
            <SaleBadge sale={sale} />
          </Link>
        </li>} />
      </section>)}
  </>
}
