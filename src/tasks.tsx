import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { Field, formValues, Heading, Notice, PagedList, Select, useQuery, useSave } from './components'
import * as api from './lib/api'
import { daysBetween, displayDate, displayWeekdayDate, listingTitle, monthRange, quickTaskTime, shiftDay } from './lib/format'
import { Icon } from './icon'
import { googleTaskUrl, taskCalendarLink, taskIcs } from './lib/task-calendar'
import type { Profile, Task } from './types'

const weekdays = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
const taskDate = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'Europe/Istanbul' })
const taskWeekday = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', timeZone: 'Europe/Istanbul' })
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
      <button type="button" className="secondary" aria-label="Önceki ay" onClick={() => changeMonth(-1)}><Icon path="m15 6-6 6 6 6" /></button>
      <h2>{monthLabel.format(new Date(start + 'T12:00:00Z'))}</h2>
      <button type="button" className="secondary" aria-label="Sonraki ay" onClick={() => changeMonth(1)}><Icon path="m9 6 6 6-6 6" /></button>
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
          {index + 1}{count && <small className={count.overdue ? 'task-overdue' : ''} aria-hidden="true">{count.total} görev</small>}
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
  const form = <form className="form" onSubmit={submit}>
      <fieldset className="form" disabled={save.busy}>
        <Field label="Başlık" name="baslik" required maxLength={200} defaultValue={task?.baslik} />
        <div className="fields">
          <Field label="Tarih" name="tarih" type="date" required defaultValue={task?.tarih ?? date} />
          <Field label="Saat (isteğe bağlı)" name="saat" type="time" defaultValue={task?.saat?.slice(0, 5)} />
          <label>Hatırlat<select name="hatirlat" defaultValue={task?.hatirlatma_aktif ? String(task.hatirlat_dk) : 'none'}>
            {reminderOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <Select label="Öncelik" name="oncelik" options={{ normal: 'Normal', yuksek: 'Yüksek' }} defaultValue={task?.oncelik ?? 'normal'} />
          {broker ? <Select label="Kime" name="danisman_id" defaultValue={task?.danisman_id ?? advisor}
            options={{ [profile.id]: profile.ad_soyad, ...Object.fromEntries(people.filter(person => person.id !== profile.id)
              .map(person => [person.id, person.ad_soyad])) }} /> :
            <Field label="Kime" value={profile.ad_soyad} readOnly />}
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
  return task ? form : <TaskDialog title="Görev ekle" close={close} busy={save.busy}>{form}</TaskDialog>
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

function TaskRow({ task, today, changed, showAdvisor = false, showDate = false }: {
  task: Task; today: string; changed: () => void; showAdvisor?: boolean; showDate?: boolean
}) {
  const save = useSave()
  const overdue = task.tarih < today && !task.tamamlandi
  function update(values: Parameters<typeof api.updateTask>[1]) {
    void save.run(async () => { await api.updateTask(task.id, values); changed() })
  }
  return <li className="task-row">
    <div className="task-row-main">
      <label className="task-check">
        <input type="checkbox" checked={task.tamamlandi} disabled={save.busy || Boolean(task.tahsilat_satis_id)}
          onChange={event => update({ tamamlandi: event.target.checked })} aria-label={task.baslik + (task.tamamlandi ? ' görevini yeniden aç' : ' görevini tamamla')} />
      </label>
      <Link className="task-row-info" to={task.tahsilat_satis_id ? '/tahsilat-bekleyenler/' + task.tahsilat_satis_id : '/gorevler/' + task.id + '/duzenle'}>
        <span>
          <strong className={task.tamamlandi ? 'task-completed' : ''}>{task.baslik}</strong>
          <small className="muted">{[
            showDate && displayDate(task.tarih), task.musteri?.ad_soyad,
            task.portfoy && listingTitle(task.portfoy.baslik), task.oncelik === 'yuksek' && 'Yüksek öncelik',
            showAdvisor && task.danisman?.ad_soyad, task.gorev_atayan_adi && task.gorev_atayan_adi + ' atadı',
          ].filter(Boolean).join(' · ')}</small>
        </span>
        <span className={overdue ? 'task-overdue' : 'muted'}>{task.saat?.slice(0, 5) ?? 'Gün içinde'}</span>
      </Link>
    </div>
    {save.error && <Notice error>{save.error}</Notice>}
  </li>
}

function TodayAndTomorrow({ today, tomorrow, advisor, render, addTomorrow, retry, count, broker }: {
  today: string; tomorrow: string; advisor?: string; render: (task: Task) => ReactNode; addTomorrow: () => void; retry: () => void; count?: number; broker: boolean
}) {
  const headingId = useId()
  const { data, error } = useQuery(useCallback(async () => {
    if (broker) await api.prepareCollectionTasks()
    return api.tasksTodayAndTomorrow(today, advisor)
  }, [today, advisor, broker]))
  const loadToday = useCallback((offset: number) => offset === 0 && data
    ? Promise.resolve(data.today) : api.tasks({ advisor, start: today, end: tomorrow }, offset),
  [advisor, today, tomorrow, data])
  const loadTomorrow = useCallback((offset: number) => offset === 0 && data
    ? Promise.resolve(data.tomorrow) : api.tasks({ advisor, start: tomorrow, end: shiftDay(tomorrow, 1), completed: false }, offset),
  [advisor, tomorrow, data])

  return <>
    <section className="panel">
      <h2>Bugün{count !== undefined && ' · ' + count}</h2>
      {data ? <PagedList load={loadToday} empty="Bu görünümde görev yok." render={render} />
        : <Notice error={Boolean(error)}>{error ?? 'Yükleniyor…'}</Notice>}
      {error && <button type="button" className="secondary" onClick={retry}>Tekrar dene</button>}
    </section>
    <section className="panel" aria-labelledby={headingId}>
      <h2 id={headingId}>Yarın · {taskWeekday.format(new Date(tomorrow + 'T12:00:00Z'))}</h2>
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
  const todayDate = new Date(today + 'T12:00:00Z')
  const initialDate = startTomorrow ? tomorrow : today
  const [selected, setSelected] = useState(initialDate)
  const [month, setMonth] = useState(initialDate)
  const [calendar, setCalendar] = useState(false)
  const [advisor, setAdvisor] = useState(profile.id)
  const [filter, setFilter] = useState<Filter>('day')
  const [revision, setRevision] = useState(0)
  const [quick, setQuick] = useState('')
  const [editor, setEditor] = useState<string | null>(null)
  const quickSave = useSave()
  const broker = profile.rol === 'broker'
  const people = useQuery(useCallback(() => broker ? api.officeProfiles() : Promise.resolve([]), [broker]))
  const scope = advisor || undefined
  const showingToday = filter === 'day' && selected === today
  const weekStart = monday(today)
  const sectionCounts = useQuery(useCallback(() => {
    if (!showingToday) return Promise.resolve(undefined)
    return (broker ? api.prepareCollectionTasks() : Promise.resolve()).then(() => api.taskSectionCounts(today, scope)).then(counts => ({ ...counts, revision }))
  }, [showingToday, today, scope, revision, broker]))
  const start = filter === 'week' ? weekStart : filter === 'day' ? selected : undefined
  const end = filter === 'week' ? shiftDay(weekStart, 7) : filter === 'day' ? shiftDay(selected, 1) : undefined
  const completed = filter === 'completed' ? true : undefined
  const load = useCallback((offset: number) => api.tasks({ advisor: scope, start, end, completed }, offset), [scope, start, end, completed])
  const overdue = useCallback(async (offset: number) => {
    if (broker && offset === 0) await api.prepareCollectionTasks()
    return api.tasks({ advisor: scope, end: today, completed: false }, offset)
  }, [scope, today, broker])
  function changed() { setRevision(value => value + 1); refreshCount() }
  function choose(date: string) { setSelected(date); setMonth(date); setFilter('day') }
  function quickAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = quick.trim()
    if (!title) return
    void quickSave.run(async () => {
      await api.saveTask({ baslik: title, tarih: selected, saat: quickTaskTime(title), hatirlatma_aktif: false, ...(broker ? { danisman_id: advisor || profile.id } : {}) })
      setQuick('')
      choose(selected)
      changed()
    })
  }
  function render(task: Task, showDate = false) {
    return <TaskRow key={task.id} task={task} today={today} changed={changed} showAdvisor={!advisor} showDate={showDate} />
  }
  return <div className="form">
    <div className="page-heading">
      <div><p className="muted">{taskDate.format(todayDate)}, {taskWeekday.format(todayDate)}</p><h1>Görevler</h1></div>
      <button type="button" className="secondary icon-button" aria-label={calendar ? 'Aylık görev takvimini kapat' : 'Aylık görev takvimini aç'}
        aria-expanded={calendar} onClick={() => setCalendar(!calendar)}><Icon path="M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4" /></button>
    </div>
    {broker && (people.data ? <Select label="Danışman" value={advisor} onChange={event => setAdvisor(event.target.value)} options={{
      [profile.id]: profile.ad_soyad, '': 'Tümü', ...Object.fromEntries(people.data.filter(person => person.id !== profile.id)
        .map(person => [person.id, person.ad_soyad])),
    }} /> : <Notice error={Boolean(people.error)}>{people.error ?? 'Danışmanlar yükleniyor…'}</Notice>)}
    <TaskWeek revision={revision} start={monday(selected)} today={today}
      advisor={scope} selected={selected} choose={choose} />
    {calendar && <TaskMonth key={month.slice(0, 7) + ':' + advisor + ':' + revision} month={month} selected={selected} today={today}
      advisor={scope} choose={date => { choose(date); setCalendar(false) }} changeMonth={offset => setMonth(monthRange(month, offset).start)} />}
    <div className="customer-tabs" role="group" aria-label="Görev filtreleri">
      {(Object.keys(filters) as Filter[]).map(value => <button key={value} type="button"
        aria-pressed={value === filter}
        onClick={() => { if (value === 'week') setMonth(today); setFilter(value) }}>{filters[value]}</button>)}
    </div>
    <form className="task-quick" onSubmit={quickAdd}>
      <Icon path="M12 5v14 M5 12h14" />
      <input aria-label={'Görev yaz · ' + displayDate(selected)} placeholder="Görev yaz… örn. 14:00 tapu randevusu"
        maxLength={200} value={quick} onChange={event => setQuick(event.target.value)} disabled={quickSave.busy} required />
      <button className={editor ? 'secondary' : 'primary'} disabled={quickSave.busy}>Ekle</button>
    </form>
    <button type="button" className="secondary justify-self-start" onClick={() => setEditor(selected)}>+ Görev</button>
    {sectionCounts.error && <Notice error>{sectionCounts.error}</Notice>}
    {quickSave.error && <Notice error>{quickSave.error}</Notice>}
    {showingToday && <section className="panel">
      <h2 className="task-overdue">Geciken{sectionCounts.data && ' · ' + sectionCounts.data.overdue}</h2>
      <PagedList key={advisor + ':' + today + ':' + revision} load={overdue} empty="Geciken görev yok." render={task => render(task, true)} />
    </section>}
    {showingToday ? <TodayAndTomorrow key={[advisor, today, revision].join(':')}
      today={today} tomorrow={tomorrow} advisor={scope} render={render} broker={broker} count={sectionCounts.data?.today}
      addTomorrow={() => setEditor(tomorrow)} retry={() => setRevision(value => value + 1)} /> : <section className="panel">
      <h2>{filter === 'day' ? displayDate(selected) : filters[filter]}</h2>
      <PagedList key={[advisor, start, end, filter, revision].join(':')} load={load} empty="Bu görünümde görev yok."
        render={task => render(task, filter !== 'day')} />
    </section>}
    {editor && <TaskEditor date={editor} advisor={advisor || profile.id}
      people={people.data ?? []} profile={profile} close={() => setEditor(null)}
      changed={(date, targetAdvisor) => {
        if (!showingToday || editor !== tomorrow || date !== tomorrow) choose(date)
        if (advisor && targetAdvisor) setAdvisor(targetAdvisor)
        changed()
      }} />}
  </div>
}

function TaskWeek({ start, selected, today, advisor, choose, revision }: {
  revision: number; start: string; selected: string; today: string; advisor?: string; choose: (date: string) => void
}) {
  const touch = useRef<{ x: number; y: number } | null>(null)
  const focusSelected = useRef(false)
  const week = useRef<HTMLDivElement>(null)
  const end = shiftDay(start, 7)
  const { data, error } = useQuery(useCallback(async () => ({
    start, advisor, revision, tasks: await api.taskCalendar(start, end, advisor),
  }), [start, end, advisor, revision]))
  const tasks = data?.start === start && data.advisor === advisor ? data.tasks : []
  useEffect(() => {
    if (!focusSelected.current) return
    week.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus()
    focusSelected.current = false
  }, [selected])
  return <>
    <div ref={week} className="task-week" role="group" aria-label="Görev haftası"
      onTouchStart={event => {
        const { clientX: x, clientY: y } = event.touches[0]
        touch.current = event.touches.length === 1 ? { x, y } : null
      }}
      onTouchCancel={() => { touch.current = null }}
      onTouchEnd={event => {
        const origin = touch.current
        touch.current = null
        if (!origin || event.touches.length) return
        const { clientX, clientY } = event.changedTouches[0]
        const delta = clientX - origin.x
        if (Math.abs(delta) > 45 && Math.abs(delta) > Math.abs(clientY - origin.y) * 1.5) {
          choose(shiftDay(selected, delta < 0 ? 7 : -7))
        }
      }}
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        focusSelected.current = true
        choose(shiftDay(selected, event.key === 'ArrowLeft' ? -7 : 7))
      }}>
      {weekdays.map((label, index) => {
        const date = shiftDay(start, index)
        const entries = tasks.filter(task => task.tarih === date)
        const late = date < today && entries.some(task => !task.tamamlandi)
        return <button type="button" key={index} aria-pressed={date === selected}
          aria-label={displayWeekdayDate(date) + (entries.length ? `, ${entries.length} görev` : '') + (late ? ', geciken görev var' : '')}
          onClick={() => choose(date)}>
          <span>{label}</span><strong>{Number(date.slice(-2))}</strong>
          <i className={late ? 'late' : entries.length ? 'has-task' : undefined} aria-hidden="true" />
        </button>
      })}
    </div>
    {error && <Notice error>{error}</Notice>}
  </>
}

function TaskCalendarAction({ task, userId }: { task: Task; userId: string }) {
  const save = useSave()
  const [readyUrl, setReadyUrl] = useState<string>()
  const [copyStatus, setCopyStatus] = useState<{ message: string; error?: boolean }>()
  const calendarLink = readyUrl && taskCalendarLink(readyUrl, navigator)

  async function copyLink() {
    if (!readyUrl) return
    try {
      await navigator.clipboard.writeText(readyUrl)
      setCopyStatus({ message: 'Bağlantı kopyalandı. Safari’nin adres alanına yapıştırabilirsiniz.' })
    } catch {
      setCopyStatus({ message: 'Bağlantı kopyalanamadı. Tekrar deneyin veya Google Takvim’i kullanın.', error: true })
    }
  }

  function prepare() {
    void save.run(async () => {
      let timer: number | undefined
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error('Takvim dosyası zamanında hazırlanamadı. Tekrar deneyebilirsiniz.')), 15_000)
        })
        setReadyUrl(await Promise.race([api.publishTaskCalendar(userId, task.id, taskIcs(task)), timeout]))
      } finally {
        window.clearTimeout(timer)
      }
    })
  }

  return <div className="form">
    <div className="task-actions">
      {calendarLink ? <a className="secondary" href={calendarLink.href}
        target={calendarLink.ios ? undefined : '_blank'} rel="noopener">Takvimde aç</a> :
        <button type="button" className="secondary" disabled={save.busy} onClick={prepare}>
          {save.busy ? 'Hazırlanıyor…' : 'iPhone takvimime ekle'}
        </button>}
      <a className="secondary" href={googleTaskUrl(task)} target="_blank" rel="noreferrer">Google Takvim'e ekle</a>
    </div>
    {calendarLink && <div>
      <p className="muted">{calendarLink.ios ? "Safari açılır; çıkan ekranda Ekle'ye dokunun." : "Açılan ekranda Ekle'ye dokunun."}</p>
      <button type="button" className="text-button" onClick={() => void copyLink()}>Bağlantıyı kopyala</button>
      {copyStatus && <Notice error={copyStatus.error}>{copyStatus.message}</Notice>}
    </div>}
    {save.error && <Notice error>{save.error}</Notice>}
  </div>
}

export function TaskEditPage({ profile, today, refreshCount }: {
  profile: Profile; today: string; refreshCount: () => void
}) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: task, error } = useQuery(useCallback(() => api.getTask(id!), [id]))
  const broker = profile.rol === 'broker'
  const people = useQuery(useCallback(() => broker ? api.officeProfiles() : Promise.resolve([]), [broker]))
  const [deleting, setDeleting] = useState(false)
  const save = useSave()
  const done = () => { refreshCount(); navigate('/') }
  if (task?.tahsilat_satis_id) return <Navigate replace to={'/tahsilat-bekleyenler/' + task.tahsilat_satis_id} />
  return <>
    <Link className="back" to="/">← Görevler</Link>
    <Heading title="Görevi düzenle" />
    {people.error && <Notice error>{people.error}</Notice>}
    {!task ? <Notice error={Boolean(error)}>{error ?? 'Görev yükleniyor…'}</Notice> : <section className="panel form">
      <TaskEditor task={task} date={task.tarih} advisor={task.danisman_id} profile={profile}
        people={people.data ?? (task.danisman ? [{ ...profile, id: task.danisman_id, ad_soyad: task.danisman.ad_soyad }] : [])}
        close={() => navigate('/')} changed={refreshCount} />
      <div className="task-actions">
        {!task.tamamlandi && task.tarih !== shiftDay(today, 1) && <button className="secondary" disabled={save.busy}
          onClick={() => void save.run(async () => { await api.updateTask(task.id, { tarih: shiftDay(today, 1) }); done() })}>Yarına ertele</button>}
        <button className="danger" onClick={() => setDeleting(true)}>Sil</button>
      </div>
      <TaskCalendarAction key={task.id} task={task} userId={profile.id} />
      <div className="task-links">
        {task.musteri && <Link to={'/musteriler/' + task.musteri_id}>{task.musteri.ad_soyad}</Link>}
        {task.portfoy && <Link to={'/portfoyler/' + task.portfoy_id}>{listingTitle(task.portfoy.baslik)}</Link>}
      </div>
      {save.error && <Notice error>{save.error}</Notice>}
      {deleting && <TaskDelete task={task} close={() => setDeleting(false)} changed={done} />}
    </section>}
  </>
}
