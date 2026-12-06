import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { Field, Notice, PagedList, Search, Select, ShowingRow, useQuery } from './components'
import { officeCustomers, officeShowings, pageSize } from './lib/api'
import { categories, customerOperations, customerStatuses, interests, money, searchable } from './lib/format'
import type { OfficeCustomer, Property } from './types'

function budgetLabel({ butce_min: min, butce_max: max }: OfficeCustomer) {
  const lira = (value: number) => money(value).replace('₺', '').trim() + ' ₺'
  if (min !== null && max !== null) return lira(min) + ' – ' + lira(max)
  if (min !== null) return 'En az ' + lira(min)
  if (max !== null) return 'En fazla ' + lira(max)
  return 'Bütçe belirtilmemiş'
}

function OfficeCustomerCard({ row, broker }: { row: OfficeCustomer; broker: boolean }) {
  const [expanded, setExpanded] = useState(false)
  const history = useCallback((offset: number) => officeShowings({ customer: row.id }, offset), [row.id])
  const criteria = [
    row.aradigi && categories[row.aradigi],
    row.oda_tercihi,
    row.islem_tipi && customerOperations[row.islem_tipi],
  ].filter(Boolean).join(' · ')
  const content = <>
    <strong>{row.ad_soyad}</strong>
    <span>{budgetLabel(row)}</span>
    {criteria && <span>{criteria}</span>}
    {row.bolge_tercihi && <span className="muted">{row.bolge_tercihi}</span>}
    <span className="chips">
      {row.sicaklik && <span className="customer-badge" data-interest={row.sicaklik}>{interests[row.sicaklik]}</span>}
      <span className="customer-badge">Danışman: {row.danisman_adi}</span>
    </span>
  </>
  return <li>
    {row.benim || broker
      ? <Link className="record record-link" to={'/musteriler/' + row.id}>{content}</Link>
      : <details className="office-customer-summary" onToggle={event => setExpanded(event.currentTarget.open)}>
          <summary className="record record-link">{content}<span className="office-summary-toggle" aria-hidden="true" /></summary>
          <div className="office-summary-body">
            <p>Durum: {customerStatuses[row.durum]}</p>
            <p className="muted">Telefon ve müşteri kaydındaki notlar yalnızca müşterinin danışmanına görünür</p>
            <h3 className="my-2 font-semibold">Gösterim geçmişi</h3>
            {expanded && <PagedList load={history} empty="Bu müşteri için henüz gösterim kaydı yok." render={showing =>
              <ShowingRow key={showing.id} showing={showing} context="customer" />} />}
          </div>
        </details>}
  </li>
}

function OfficeCustomerList({ rows, broker, empty }: { rows: OfficeCustomer[]; broker: boolean; empty: string }) {
  const load = useCallback(async (offset: number) => ({
    items: rows.slice(offset, offset + pageSize),
    next: offset + pageSize < rows.length ? offset + pageSize : null,
    count: rows.length,
  }), [rows])
  return <PagedList load={load} countLabel="müşteri" empty={empty}
    render={row => <OfficeCustomerCard key={row.id} row={row} broker={broker} />} />
}

export function OfficeCustomers({ broker }: { broker: boolean }) {
  const { data, error } = useQuery(officeCustomers)
  const [search, setSearch] = useState('')
  const [advisor, setAdvisor] = useState('')
  const [category, setCategory] = useState('')
  const [operation, setOperation] = useState('')
  const [minimum, setMinimum] = useState('')
  const [maximum, setMaximum] = useState('')
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Ofis müşterileri yükleniyor…'}</Notice>

  const advisors = new Map(data.map(row => [row.danisman_id, row.danisman_adi]))
  const advisorOptions = Object.fromEntries([...advisors].sort((a, b) => a[1].localeCompare(b[1], 'tr')))
  const min = minimum === '' ? null : Number(minimum)
  const max = maximum === '' ? null : Number(maximum)
  const invalidBudget = (min !== null && min < 0) || (max !== null && max < 0)
    || (min !== null && max !== null && min > max)
  const needle = searchable(search)
  const rows = data.filter(row =>
    (!advisor || row.danisman_id === advisor)
    && (!category || row.aradigi === category)
    && (!operation || row.islem_tipi === operation)
    && searchable(row.ad_soyad).includes(needle)
    && ((min === null && max === null) || row.butce_min !== null || row.butce_max !== null)
    && (min === null || row.butce_max === null || row.butce_max >= min)
    && (max === null || row.butce_min === null || row.butce_min <= max),
  )
  return <>
    <div className="panel filters">
      <Search label="Ada göre ara" value={search} setValue={setSearch} />
      <Select label="Danışman" options={{ '': 'Tümü', ...advisorOptions }} value={advisor}
        onChange={event => setAdvisor(event.target.value)} />
      <Select label="Aradığı tür" options={{ '': 'Tümü', ...categories }} value={category}
        onChange={event => setCategory(event.target.value)} />
      <Select label="İşlem tipi" options={{ '': 'Tümü', ...customerOperations }} value={operation}
        onChange={event => setOperation(event.target.value)} />
      <fieldset className="fields office-budget-filter">
        <legend>Bütçe aralığı</legend>
        <Field label="En az (₺)" type="number" min="0" step="any" value={minimum}
          onChange={event => setMinimum(event.target.value)} />
        <Field label="En fazla (₺)" type="number" min="0" step="any" value={maximum}
          onChange={event => setMaximum(event.target.value)} />
      </fieldset>
    </div>
    {invalidBudget
      ? <Notice error>Bütçe sınırları sıfır veya daha büyük olmalı ve en az tutar en fazla tutarı aşmamalı.</Notice>
      : <OfficeCustomerList key={JSON.stringify([needle, advisor, category, operation, min, max])}
          rows={rows} broker={broker} empty="Müşteri bulunamadı." />}
  </>
}

export function MatchingCustomers({ property, broker }: { property: Property; broker: boolean }) {
  const { kategori, islem_tipi, fiyat } = property
  const load = useCallback(async () => {
    if (fiyat === null) return []
    const rows = await officeCustomers({ kategori, islem_tipi })
    return rows.filter(({ butce_min: min, butce_max: max }) =>
      (min !== null || max !== null)
      && (min === null || fiyat * 10 >= min * 9)
      && (max === null || fiyat * 10 <= max * 11),
    )
  }, [kategori, islem_tipi, fiyat])
  const { data, error } = useQuery(load)
  return <section>
    <h2>Bu portföye uygun müşteriler</h2>
    {fiyat === null ? <Notice>Eşleştirme için portföy fiyatı gerekli.</Notice>
      : data ? <OfficeCustomerList rows={data} broker={broker} empty="Bu portföye uygun müşteri bulunamadı." />
      : <Notice error={Boolean(error)}>{error ?? 'Uygun müşteriler yükleniyor…'}</Notice>}
  </section>
}
