import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Field, formValues, Heading, Notice, PagedList, Select, useQuery, useSave } from './components'
import * as api from './lib/api'
import { daysBetween, displayDate, displayWeekdayDate, listingTitle, monthRange, shiftDay } from './lib/format'
import { googleTaskUrl, openTaskCalendar } from './lib/task-calendar'
import type { Profile, Task } from './types'

const tomorrowPath = '/gorevler?gun=yarin'
const weekdays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const monthLabel = new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' })
const reminderOptions = [
  ['none', 'Yok'], ['0', 'Tam zamanında'], ['5', '5 dk önce'], ['15', '15 dk önce'],
  ['30', '30 dk önce'], ['60', '1 saat önce'], ['120', '2 saat önce'], ['1440', '1 gün önce'],
]
const filters = { day: 'Gün', week: 'Bu hafta', completed: 'Tamamlananlar' }
type Filter = keyof typeof filters

function monday(date: string) {
  const weekday = new Date(date + 'T12:00:00Z').getUTCDay()
  return shiftDay(date, -((weekday + 6) % 7))
}

function TaskMonth({ month, selected, today, advisor, choose, changeMonth }: {
  month: string; selected: string; today: string; advisor?: string
  choose: (date: string) => void; changeMonth: (offset: number) => void
}) {
  const { start, end } = monthRange(month)
  const { data, error } = useQuery(useCallback(() => api.taskCalendar(start, end, advisor), [start, end, advisor]))
  const counts = new Map<string, { total: number; overdue: boolean }>()
  for (const task of data ?? []) {
    const count = counts.get(task.tarih) ?? { total: 0, overdue: false }
    count.total++
    count.overdue ||= !task.tamamlandi && task.tarih < today
    counts.set(task.tarih, count)
  }
  const blanks = daysBetween(monday(start), start)
  return <section className="panel task-month" aria-label="Görev takvimi">
    <div className="task-month-header">
      <button type="button" className="secondary" aria-label="Önceki ay" onClick={() => changeMonth(-1)}>‹</button>
      <h2>{monthLabel.format(new Date(start + 'T12:00:00Z'))}</h2>
      <button type="button" className="secondary" aria-label="Sonraki ay" onClick={() => changeMonth(1)}>›</button>
      <button type="button" className="secondary" onClick={() => choose(today)}>Bugün</button>
    </div>
    <div className="task-month-grid">
      {weekdays.map(label => <span key={label}>{label}</span>)}
      {Array.from({ length: blanks }, (_, index) => <span key={'blank' + index} aria-hidden="true" />)}
      {Array.from({ length: daysBetween(start, end) }, (_, index) => {
        const date = shiftDay(start, index)
        const count = counts.get(date)
        return <button type="button" key={date} aria-current={date === today ? 'date' : undefined}
          aria-pressed={date === selected} onClick={() => choose(date)}
          aria-label={displayDate(date) + (count ? ', ' + count.total + ' görev' + (count.overdue ? ', geciken görev var' : '') : '')}>
          {index + 1}{count && <small className={count.overdue ? 'task-overdue' : ''} aria-hidden="true">● {count.total}</small>}
        </button>
      })}
    </div>
    {!data && <Notice error={Boolean(error)}>{error ?? 'Görev takvimi yükleniyor…'}</Notice>}
  </section>
}

function TaskDialog({ title, close, busy = false, children }: {
  title: string; close: () => void; busy?: boolean; children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  return <dialog ref={dialog} className="task-dialog panel" aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <h2 id={titleId}>{title}</h2>{children}
  </dialog>
}

function TaskEditor({ task, date, advisor, profile, people, close, changed }: {
  task?: Task; date: string; advisor: string; profile: Profile; people: Profile[]; close: () => void; changed: (date: string, advisor?: string) => void
}) {
  const save = useSave()
  const broker = profile.rol === 'broker'
  const { data, error } = useQuery(useCallback(() => api.taskOptions(broker ? undefined : profile.id), [broker, profile.id]))
  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    const reminder = values.text('hatirlat')
    const targetDate = values.text('tarih')
    const targetAdvisor = broker ? values.text('danisman_id') : undefined
    void save.run(async () => {
      if (!values.text('baslik')) throw new Error('Görev başlığını girin.')
      await api.saveTask({
        baslik: values.text('baslik'), tarih: targetDate, saat: values.optional('saat'),
        notlar: values.optional('notlar'), hatirlat_dk: Number(reminder === 'none' ? 0 : reminder) as Task['hatirlat_dk'],
        hatirlatma_aktif: reminder !== 'none', oncelik: values.text('oncelik') as Task['oncelik'],
        musteri_id: values.optional('musteri_id') ?? (data ? null : task?.musteri_id),
        portfoy_id: values.optional('portfoy_id') ?? (data ? null : task?.portfoy_id),
        ...(targetAdvisor ? { danisman_id: targetAdvisor } : {}),
      }, task?.id)
      changed(targetDate, targetAdvisor)
      close()
    })
  }
  return <TaskDialog title={task ? 'Görevi düzenle' : 'Görev ekle'} close={close} busy={save.busy}>
    <form className="form" onSubmit={submit}>
      <fieldset className="form" disabled={save.busy}>
        <Field label="Başlık" name="baslik" required maxLength={200} defaultValue={task?.baslik} />
        <div className="fields">
          <Field label="Tarih" name="tarih" type="date" required defaultValue={task?.tarih ?? date} />
          <Field label="Saat (isteğe bağlı)" name="saat" type="time" defaultValue={task?.saat?.slice(0, 5)} />
          <label>Hatırlat<select name="hatirlat" defaultValue={task?.hatirlatma_aktif ? String(task.hatirlat_dk) : 'none'}>
            {reminderOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <Select label="Öncelik" name="oncelik" options={{ normal: 'Normal', yuksek: 'Yüksek' }} defaultValue={task?.oncelik ?? 'normal'} />
          {broker && <Select label="Kime" name="danisman_id" defaultValue={task?.danisman_id ?? advisor}
            options={{ [profile.id]: 'Benim', ...Object.fromEntries(people.filter(person => person.id !== profile.id)
              .map(person => [person.id, person.ad_soyad])) }} />}
          {data && <>
            <Select label="Müşteri" name="musteri_id" defaultValue={task?.musteri_id ?? ''} options={{
              '': 'Bağlama', ...(task?.musteri_id ? { [task.musteri_id]: task.musteri?.ad_soyad ?? 'Bağlı müşteri' } : {}),
              ...Object.fromEntries(data.customers.map(row => [row.id, row.ad_soyad])),
            }} />
            <Select label="Portföy" name="portfoy_id" defaultValue={task?.portfoy_id ?? ''} options={{
              '': 'Bağlama', ...(task?.portfoy_id ? { [task.portfoy_id]: task.portfoy?.baslik ?? 'Bağlı portföy' } : {}),
              ...Object.fromEntries(data.properties.map(row => [row.id, row.portfoy_no + ' · ' + listingTitle(row.baslik)])),
            }} />
          </>}
        </div>
        {!data && <Notice error={Boolean(error)}>{error ?? 'Müşteriler ve portföyler yükleniyor…'}</Notice>}
        <label>Not<textarea name="notlar" maxLength={2000} defaultValue={task?.notlar ?? ''} /></label>
      </fieldset>
      {save.error && <Notice error>{save.error}</Notice>}
      <div className="task-actions">
        <button type="button" className="secondary" onClick={close} disabled={save.busy}>Vazgeç</button>
        <button className="primary" disabled={save.busy || (!data && !error)}>Kaydet</button>
      </div>
    </form>
  </TaskDialog>
}

function TaskDelete({ task, close, changed }: { task: Task; close: () => void; changed: () => void }) {
  const save = useSave()
  return <TaskDialog title="Görevi sil" busy={save.busy} close={close}>
    <p>“{task.baslik}” görevi silinsin mi?</p>
    {save.error && <Notice error>{save.error}</Notice>}
    <div className="task-actions">
      <button className="secondary" disabled={save.busy} onClick={close}>Vazgeç</button>
      <button className="danger" disabled={save.busy} onClick={() => void save.run(async () => {
        await api.deleteTask(task.id)
        close()
        changed()
      })}>Sil</button>
    </div>
  </TaskDialog>
}

function TaskRow({ task, today, changed, showAdvisor = false, showDate = false, actions }: {
  task: Task; today: string; changed: () => void; showAdvisor?: boolean; showDate?: boolean
  actions?: { edit: () => void; remove: () => void }
}) {
  const save = useSave()
  const overdue = task.tarih < today && !task.tamamlandi
  function update(values: Parameters<typeof api.updateTask>[1]) {
    void save.run(async () => { await api.updateTask(task.id, values); changed() })
  }
  return <li className="task-row">
    <div className="task-row-main">
      <label className="task-check">
        <input type="checkbox" checked={task.tamamlandi} disabled={save.busy}
          onChange={event => update({ tamamlandi: event.target.checked })} aria-label={task.baslik + (task.tamamlandi ? ' görevini yeniden aç' : ' görevini tamamla')} />
      </label>
      <div className="task-row-info">
        <strong className={task.tamamlandi ? 'line-through' : ''}>{task.baslik}</strong>
        <p className="muted">
          {showDate && <span className={overdue ? 'task-overdue' : ''}>{displayDate(task.tarih)} · </span>}
          {task.saat?.slice(0, 5) ?? 'Gün içinde'}
          {task.oncelik === 'yuksek' && <span className="task-overdue"> · ● Yüksek öncelik</span>}
          {showAdvisor && task.danisman && ' · ' + task.danisman.ad_soyad}
        </p>
        {task.gorev_atayan_adi && <p className="muted">{task.gorev_atayan_adi} atadı</p>}
        <div className="task-links">
          {task.musteri && <Link to={'/musteriler/' + task.musteri_id}>{task.musteri.ad_soyad}</Link>}
          {task.portfoy && <Link to={'/portfoyler/' + task.portfoy_id}>{listingTitle(task.portfoy.baslik)}</Link>}
        </div>
      </div>
    </div>
    {actions && <div className="task-actions">
      {!task.tamamlandi && task.tarih !== shiftDay(today, 1) && <button className="secondary" disabled={save.busy} onClick={() => update({ tarih: shiftDay(today, 1) })}>Yarına ertele</button>}
      <button className="secondary" disabled={save.busy} onClick={actions.edit}>Düzenle</button>
      <button className="secondary" disabled={save.busy} onClick={actions.remove}>Sil</button>
      <button className="secondary" onClick={() => openTaskCalendar(task)}>iPhone takvimime ekle</button>
      <a className="secondary inline-flex items-center" href={googleTaskUrl(task)} target="_blank" rel="noreferrer">Google Takvim</a>
    </div>}
    {save.error && <Notice error>{save.error}</Notice>}
  </li>
}

function TodayAndTomorrow({ today, tomorrow, advisor, render, addTomorrow, retry }: {
  today: string; tomorrow: string; advisor?: string; render: (task: Task) => ReactNode; addTomorrow: () => void; retry: () => void
}) {
  const headingId = useId()
  const { data, error } = useQuery(useCallback(() => api.tasksTodayAndTomorrow(today, advisor), [today, advisor]))
  const loadToday = useCallback((offset: number) => offset === 0 && data
    ? Promise.resolve(data.today) : api.tasks({ advisor, start: today, end: tomorrow }, offset),
  [advisor, today, tomorrow, data])
  const loadTomorrow = useCallback((offset: number) => offset === 0 && data
    ? Promise.resolve(data.tomorrow) : api.tasks({ advisor, start: tomorrow, end: shiftDay(tomorrow, 1), completed: false }, offset),
  [advisor, tomorrow, data])

  return <>
    <section className="panel">
      <h2>{displayDate(today)}</h2>
      {data ? <PagedList load={loadToday} empty="Bu görünümde görev yok." render={render} />
        : <Notice error={Boolean(error)}>{error ?? 'Yükleniyor…'}</Notice>}
      {error && <button type="button" className="secondary" onClick={retry}>Tekrar dene</button>}
    </section>
    <section className="panel" aria-labelledby={headingId}>
      <h2 id={headingId}>Yaklaşan görevler · Yarın ({displayWeekdayDate(tomorrow)})</h2>
      {data ? <PagedList load={loadTomorrow} empty="Yarın için görev yok" render={render} />
        : <Notice error={Boolean(error)}>{error ?? 'Yükleniyor…'}</Notice>}
      {data?.tomorrow.items.length === 0 &&
        <button type="button" className="secondary" onClick={addTomorrow}>+ Yarına görev ekle</button>}
    </section>
  </>
}

export function TasksPage({ profile, today, startTomorrow, refreshCount }: {
  profile: Profile; today: string; startTomorrow: boolean; refreshCount: () => void
}) {
  const tomorrow = shiftDay(today, 1)
  const initialDate = startTomorrow ? tomorrow : today
  const [selected, setSelected] = useState(initialDate)
  const [month, setMonth] = useState(initialDate)
  const [advisor, setAdvisor] = useState(profile.id)
  const [filter, setFilter] = useState<Filter>('day')
  const [revision, setRevision] = useState(0)
  const [quick, setQuick] = useState('')
  const [editor, setEditor] = useState<{ date: string; task?: Task } | null>(null)
  const [deleting, setDeleting] = useState<Task | null>(null)
  const quickSave = useSave()
  const broker = profile.rol === 'broker'
  const people = useQuery(useCallback(() => broker ? api.officeProfiles() : Promise.resolve([]), [broker]))
  const scope = advisor || undefined
  const showingToday = filter === 'day' && selected === today
  const weekStart = monday(today)
  const start = filter === 'week' ? weekStart : filter === 'day' ? selected : undefined
  const end = filter === 'week' ? shiftDay(weekStart, 7) : filter === 'day' ? shiftDay(selected, 1) : undefined
  const completed = filter === 'completed' ? true : undefined
  const load = useCallback((offset: number) => api.tasks({ advisor: scope, start, end, completed }, offset), [scope, start, end, completed])
  const overdue = useCallback((offset: number) => api.tasks({ advisor: scope, end: today, completed: false }, offset), [scope, today])
  function changed() { setRevision(value => value + 1); refreshCount() }
  function choose(date: string) { setSelected(date); setMonth(date); setFilter('day') }
  function quickAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = quick.trim()
    if (!title) return
    void quickSave.run(async () => {
      await api.saveTask({ baslik: title, tarih: selected, hatirlatma_aktif: false, ...(broker ? { danisman_id: advisor || profile.id } : {}) })
      setQuick('')
      choose(selected)
      changed()
    })
  }
  function render(task: Task, showDate = false) {
    return <TaskRow key={task.id} task={task} today={today} changed={changed} showAdvisor={!advisor} showDate={showDate}
      actions={{ edit: () => setEditor({ date: task.tarih, task }), remove: () => setDeleting(task) }} />
  }
  return <div className="form">
    <Heading title="Görevler"><button className="primary" onClick={() => setEditor({ date: selected })}>+ Görev</button></Heading>
    {broker && (people.data ? <Select label="Danışman" value={advisor} onChange={event => setAdvisor(event.target.value)} options={{
      [profile.id]: 'Benim', '': 'Tümü', ...Object.fromEntries(people.data.filter(person => person.id !== profile.id)
        .map(person => [person.id, person.ad_soyad])),
    }} /> : <Notice error={Boolean(people.error)}>{people.error ?? 'Danışmanlar yükleniyor…'}</Notice>)}
    <TaskMonth key={month.slice(0, 7) + ':' + advisor + ':' + revision} month={month} selected={selected} today={today}
      advisor={scope} choose={choose} changeMonth={offset => setMonth(monthRange(month, offset).start)} />
    <div className="task-actions" role="group" aria-label="Görev filtreleri">
      {(Object.keys(filters) as Filter[]).map(value => <button key={value} type="button"
        className={value === filter ? 'primary' : 'secondary'} aria-pressed={value === filter}
        onClick={() => { if (value === 'week') setMonth(today); setFilter(value) }}>{filters[value]}</button>)}
    </div>
    <form className="task-quick" onSubmit={quickAdd}>
      <input aria-label={'Görev yaz, Enter · ' + displayDate(selected)} placeholder="Görev yaz, Enter"
        maxLength={200} value={quick} onChange={event => setQuick(event.target.value)} disabled={quickSave.busy} required />
      <button className="secondary" disabled={quickSave.busy}>Ekle</button>
    </form>
    {quickSave.error && <Notice error>{quickSave.error}</Notice>}
    {showingToday && <section className="panel">
      <h2>Gecikenler</h2>
      <PagedList key={advisor + ':' + today + ':' + revision} load={overdue} empty="Geciken görev yok." render={task => render(task, true)} />
    </section>}
    {showingToday ? <TodayAndTomorrow key={[advisor, today, revision].join(':')}
      today={today} tomorrow={tomorrow} advisor={scope} render={render}
      addTomorrow={() => setEditor({ date: tomorrow })} retry={() => setRevision(value => value + 1)} /> : <section className="panel">
      <h2>{filter === 'day' ? displayDate(selected) : filters[filter]}</h2>
      <PagedList key={[advisor, start, end, filter, revision].join(':')} load={load} empty="Bu görünümde görev yok."
        render={task => render(task, filter !== 'day')} />
    </section>}
    {editor && <TaskEditor task={editor.task} date={editor.date} advisor={advisor || profile.id}
      people={people.data ?? []} profile={profile} close={() => setEditor(null)}
      changed={(date, targetAdvisor) => {
        if (!showingToday || editor.date !== tomorrow || date !== tomorrow) choose(date)
        if (advisor && targetAdvisor) setAdvisor(targetAdvisor)
        changed()
      }} />}
    {deleting && <TaskDelete task={deleting} close={() => setDeleting(null)} changed={changed} />}
  </div>
}

export function TodayTasks({ advisor, today, tomorrowCount, refreshCount }: {
  advisor: string; today: string; tomorrowCount: number | null; refreshCount: () => void
}) {
  const [revision, setRevision] = useState(0)
  const load = useCallback((offset: number) => api.tasks({ advisor, end: shiftDay(today, 1), completed: false }, offset), [advisor, today])
  return <section className="panel">
    <div className="page-heading"><h2>Bugünkü görevler</h2><Link className="secondary" to="/gorevler">Tüm görevler</Link></div>
    <PagedList key={today + ':' + revision} load={load} empty="Bugün için açık veya geciken görev yok."
      render={task => <TaskRow key={task.id} task={task} today={today} showDate
        changed={() => { setRevision(value => value + 1); refreshCount() }} />} />
    {tomorrowCount != null && <Link className="secondary mt-2" to={tomorrowPath}>Yarın: {tomorrowCount} görev</Link>}
  </section>
}
