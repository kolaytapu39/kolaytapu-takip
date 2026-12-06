import { useCallback, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChoiceGroup, Details, Field, Heading, Notice, formValues, useQuery, useSave } from './components'
import * as api from './lib/api'
import { displayDate, money, monthRange, shiftDay } from './lib/format'
import { expenseCategories, expenseMonthLabel, expenseTotals, formatExpenseInput, incomeByMonth } from './lib/office-expenses'
import type { ExpenseCategory } from './types'

type ExpenseRecords = Awaited<ReturnType<typeof api.officeExpenseRecords>>
type ExpenseRow = ExpenseRecords['expenses'][number]
const { pageSize } = api

export function OfficeExpenses({ today }: { today: string }) {
  const [month, setMonth] = useState(() => monthRange(today).start)
  const [view, setView] = useState('month')
  const [editor, setEditor] = useState<ExpenseRow | 'new' | null>(null)
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision(value => value + 1)
  const yearly = view === 'year'
  const year = month.slice(0, 4)
  const label = yearly ? year : expenseMonthLabel(month) + ' ' + year

  if (editor) {
    return <ExpenseForm row={editor === 'new' ? null : editor}
      initialDate={month === monthRange(today).start ? today : month}
      cancel={() => setEditor(null)} saved={date => {
        setMonth(monthRange(date).start)
        setEditor(null)
        refresh()
      }} />
  }

  function move(offset: number) {
    setMonth(monthRange(month, yearly ? offset * 12 : offset).start)
  }

  return <div className="form">
    <Link className="back justify-self-start" to="/menu">‹ Menü</Link>
    <Heading title="Ofis giderleri">
      {!yearly && <button className="primary" onClick={() => setEditor('new')}>+ Gider ekle</button>}
    </Heading>
    <ChoiceGroup legend="Görünüm" segment items={{ month: 'Ay', year: 'Yıl' }} selected={view} choose={setView} />
    <div className="expense-period">
      <button className="secondary" aria-label={yearly ? 'Önceki yıl' : 'Önceki ay'} onClick={() => move(-1)}>‹</button>
      <strong aria-live="polite">{label}</strong>
      <button className="secondary" aria-label={yearly ? 'Sonraki yıl' : 'Sonraki ay'} onClick={() => move(1)}>›</button>
    </div>
    <ExpensePeriod key={`${view}:${yearly ? year : month}:${revision}`}
      month={month} yearly={yearly} edit={setEditor} refresh={refresh} />
  </div>
}

function ExpensePeriod({ month, yearly, edit, refresh }: {
  month: string
  yearly: boolean
  edit: (row: ExpenseRow) => void
  refresh: () => void
}) {
  const [limit, setLimit] = useState(pageSize)
  const load = useCallback(async () => {
    if (!yearly) await api.prepareExpenses(month)
    const year = month.slice(0, 4) + '-01-01'
    const range = yearly ? { start: year, end: monthRange(year, 12).start } : monthRange(month)
    return api.officeExpenseRecords(range)
  }, [month, yearly])
  const { data, error } = useQuery(load)
  if (error) return <><Notice error>{error}</Notice><button className="secondary" onClick={refresh}>Tekrar dene</button></>
  if (!data) return <Notice>Giderler yükleniyor…</Notice>

  const income = incomeByMonth(data.income)
  if (yearly) return <AnnualExpenses year={month.slice(0, 4) + '-01-01'} expenses={data.expenses} income={income} />

  const totals = expenseTotals(data.expenses, income.get(month) ?? 0)
  const byCategory = new Map<ExpenseCategory, number>()
  for (const row of data.expenses) byCategory.set(row.kategori, (byCategory.get(row.kategori) ?? 0) + row.tutar)
  const categories = [...byCategory].sort((a, b) => b[1] - a[1])

  return <>
    <section className="panel form" aria-label="Ayın özeti">
      <Details entries={[
        ['Toplam gider', money(totals.total)], ['Ödenen', money(totals.paid)], ['Ödenecek', money(totals.due)],
      ]} />
      <p>Ofis geliri {money(totals.income)} − Gider {money(totals.total)} = <strong className={totals.net < 0 ? 'error' : ''}>Net {money(totals.net)}</strong></p>
    </section>
    {categories.length > 0 && <section className="panel form">
      <h2>Kategori kırılımı</h2>
      <ul className="form">
        {categories.map(([category, amount]) => <li key={category}>
          <div className="expense-bar-label"><span>{expenseCategories[category]}</span><strong>{money(amount)}</strong></div>
          <ExpenseBar value={amount} max={totals.total} />
        </li>)}
      </ul>
    </section>}
    <section className="form">
      <h2>Giderler</h2>
      {data.expenses.length === 0 ? <Notice>Bu ay için gider kaydı yok.</Notice> :
        <ul className="record-list">{data.expenses.slice(0, limit).map(row =>
          <ExpenseListRow key={row.id} row={row} edit={() => edit(row)} refresh={refresh} />)}</ul>}
      {limit < data.expenses.length && <button className="secondary more" onClick={() => setLimit(value => value + pageSize)}>Daha fazla yükle</button>}
    </section>
  </>
}

function ExpenseBar({ value, max, tone = 'expense' }: { value: number; max: number; tone?: 'expense' | 'income' | 'net' }) {
  return <div className="expense-bar" aria-hidden="true">
    <span data-tone={tone} data-negative={value < 0} style={{ width: `${max ? Math.abs(value) / max * 100 : 0}%` }} />
  </div>
}

function AnnualExpenses({ year, expenses, income }: {
  year: string
  expenses: ExpenseRow[]
  income: Map<string, number>
}) {
  const rows = Array.from({ length: 12 }, (_, index) => {
    const month = monthRange(year, index).start
    return { month, ...expenseTotals(expenses.filter(row => row.ay === month), income.get(month) ?? 0) }
  })
  const max = Math.max(...rows.flatMap(row => [row.total, Math.abs(row.income), Math.abs(row.net)]))
  return <section className="panel form">
    <h2>Yıllık gider ve gelir</h2>
    <div className="expense-table-scroll">
      <table className="expense-table">
        <thead><tr><th scope="col">Ay</th><th scope="col">Gider</th><th scope="col">Ofis geliri</th><th scope="col">Net</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.month}>
          <th scope="row">{expenseMonthLabel(row.month)}</th>
          <td>{money(row.total)}<ExpenseBar value={row.total} max={max} /></td>
          <td>{money(row.income)}<ExpenseBar value={row.income} max={max} tone="income" /></td>
          <td className={row.net < 0 ? 'error' : undefined}>{money(row.net)}<ExpenseBar value={row.net} max={max} tone="net" /></td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}

function ExpenseListRow({ row, edit, refresh }: { row: ExpenseRow; edit: () => void; refresh: () => void }) {
  const save = useSave()
  const [paid, setPaid] = useState(row.odendi)
  return <li className="panel expense-row">
    <div><strong>{row.ad}</strong><p className="muted">{expenseCategories[row.kategori]} · <time dateTime={row.tarih}>{displayDate(row.tarih)}</time></p>
      <div className="expense-tags">
        {row.kalem_id && <span className="sale-badge">Düzenli</span>}
        {row.tahmini && <span className="sale-badge">Tahmini</span>}
      </div>
    </div>
    <strong>{money(row.tutar)}</strong>
    <label className="inline-check expense-paid">
      <input type="checkbox" aria-label={row.ad + ' ödendi'} checked={paid} disabled={save.busy}
        onChange={event => {
          const checked = event.currentTarget.checked
          setPaid(checked)
          void save.run(async () => {
            try {
              await api.setExpensePaid(row.id, checked)
              refresh()
            } catch (error) {
              setPaid(!checked)
              throw error
            }
          })
        }} />
      Ödendi
    </label>
    <button className="secondary" disabled={save.busy} onClick={edit}>Düzenle</button>
    {save.error && <Notice error>{save.error}</Notice>}
  </li>
}

function ExpenseForm({ row, initialDate, cancel, saved }: {
  row: ExpenseRow | null
  initialDate: string
  cancel: () => void
  saved: (date: string) => void
}) {
  const save = useSave()
  const stop = useSave()
  const confirmation = useRef<HTMLDialogElement>(null)
  const [category, setCategory] = useState<ExpenseCategory>(row?.kategori ?? 'diger')
  const [amount, setAmount] = useState(row ? formatExpenseInput(String(row.tutar).replace('.', ',')) : '')
  const [date, setDate] = useState(row?.tarih ?? initialDate)
  const month = monthRange(date || initialDate)
  const [recurring, setRecurring] = useState('no')
  const template = row?.gider_kalemleri
  const canManage = Boolean(template?.aktif && row && (!template.bitis_ayi || template.bitis_ayi > row.ay))

  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    const newAmount = Number(amount.replaceAll('.', '').replace(',', '.'))
    void save.run(async () => {
      if (!values.text('ad')) throw new Error('Gider adını girin.')
      if (!/\d/.test(amount) || !Number.isFinite(newAmount) || newAmount < 0) throw new Error('Geçerli bir tutar girin.')
      const end = values.optional('bitis_ayi')
      await api.saveExpense(row?.id ?? null, {
        ad: values.text('ad'), kategori: category, tutar: newAmount, tarih: date, notlar: values.optional('notlar'),
      }, recurring === 'yes' ? {
        odeme_gunu: values.number('odeme_gunu') ?? Number(date.slice(8, 10)),
        degisken_tutar: values.text('degisken_tutar') === 'on', bitis_ayi: end ? end + '-01' : null,
      } : null, values.text('ileri') === 'on')
      saved(date)
    })
  }

  return <div className="form">
    <Heading title={row ? 'Gideri düzenle' : 'Gider ekle'} />
    <form className="panel form" onSubmit={submit}>
      <fieldset className="form" disabled={save.busy || stop.busy}>
        <Field label="Ad" name="ad" defaultValue={row?.ad ?? ''} maxLength={120} required />
        <ChoiceGroup legend="Kategori" items={expenseCategories} selected={category} choose={value => setCategory(value as ExpenseCategory)} />
        <Field label="Tutar (TL)" inputMode="decimal" value={amount} onChange={event => setAmount(formatExpenseInput(event.target.value))} required />
        <Field label="Tarih" name="tarih" type="date" value={date}
          min={row?.kalem_id ? row.ay : undefined} max={row?.kalem_id ? shiftDay(monthRange(row.ay).end, -1) : undefined}
          onChange={event => setDate(event.target.value)} required />
        <label>Not<textarea name="notlar" defaultValue={row?.notlar ?? ''} /></label>
        {!row && <ChoiceGroup legend="Bu düzenli (her ay tekrarlanan) bir ödeme mi?" segment
          items={{ yes: 'Evet', no: 'Hayır' }} selected={recurring} choose={setRecurring} />}
        {recurring === 'yes' && <>
          <Field key={date} label="Ayın kaçında ödeniyor?" type="number" name="odeme_gunu"
            min={1} max={31} defaultValue={Number(date.slice(8, 10)) || 1} required />
          <label className="switch-label"><input type="checkbox" role="switch" name="degisken_tutar" />Tutar her ay değişiyor mu? (elektrik, su gibi)</label>
          <Field label="Bitiş ayı (isteğe bağlı)" name="bitis_ayi" type="month" min={month.start.slice(0, 7)} />
        </>}
        {canManage && <label className="inline-check"><input type="checkbox" name="ileri" />Bundan sonraki aylara da uygula</label>}
      </fieldset>
      {save.error && <Notice error>{save.error}</Notice>}
      <div className="expense-actions">
        <button className="primary" disabled={save.busy || stop.busy}>Kaydet</button>
        <button className="secondary" type="button" onClick={cancel} disabled={save.busy || stop.busy}>Vazgeç</button>
      </div>
      {canManage && <button type="button" className="danger justify-self-start" disabled={save.busy || stop.busy}
        onClick={() => confirmation.current?.showModal()}>Düzenli ödemeyi durdur</button>}
    </form>
    {row?.kalem_id && canManage && <dialog className="task-dialog" ref={confirmation} aria-labelledby="expense-stop-title"
      onCancel={event => { if (stop.busy) event.preventDefault() }}>
      <div className="form">
        <h2 id="expense-stop-title">Düzenli ödeme durdurulsun mu?</h2>
        <p>{row.ad} için son ay {expenseMonthLabel(row.ay)} {row.ay.slice(0, 4)} olacak. Sonraki aylardaki ödenmemiş kayıtlar silinecek.</p>
        {stop.error && <Notice error>{stop.error}</Notice>}
        <div className="expense-actions">
          <button type="button" className="secondary" disabled={stop.busy} onClick={() => confirmation.current?.close()}>Vazgeç</button>
          <button type="button" className="danger" disabled={stop.busy} onClick={() => void stop.run(async () => {
            await api.stopRecurringExpense(row.kalem_id!, row.ay)
            confirmation.current?.close()
            saved(row.tarih)
          })}>Ödemeyi durdur</button>
        </div>
      </div>
    </dialog>}
  </div>
}
