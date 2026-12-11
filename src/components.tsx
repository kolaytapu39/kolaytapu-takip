import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { displayDate, listingTitle, outcomes, phoneMask } from './lib/format'
import type { Showing } from './types'

export const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'Beklenmeyen bir hata oluştu.'

export function Heading({ title, context, children }: { title: string; context?: string; children?: ReactNode }) {
  return <div className="page-heading">
    <div>{context && <p className="muted">{context}</p>}<h1>{title}</h1></div>{children}
  </div>
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <p className={error ? 'notice error' : 'notice'} role={error ? 'alert' : 'status'}>{children}</p>
}

export function Select({ label, options, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; options: Record<string, string> }) {
  return <label>{label}<select {...props}>{Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
}

export function Field({ label, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label>{label}<input {...props} /></label>
}

export function PhoneField({ initial = '', required = false, label = 'Telefon' }: { initial?: string; required?: boolean; label?: string }) {
  const [value, setValue] = useState(phoneMask(initial))
  return <Field label={label} name="telefon" type="tel" inputMode="tel" autoComplete="tel" value={value}
    required={required} placeholder="05XX XXX XX XX veya +ülke kodu" onChange={event => setValue(phoneMask(event.target.value))} />
}

export function useQuery<T>(get: () => Promise<T>) {
  const [state, setState] = useState<{ data?: T; error?: string }>({})
  useEffect(() => {
    let current = true
    get().then(data => { if (current) setState({ data }) }, error => { if (current) setState({ error: errorMessage(error) }) })
    return () => { current = false }
  }, [get])
  return state
}

interface Page<T> { items: T[]; next: number | null; count?: number | null }

export function PagedList<T>({ load, render, empty, countLabel, interactive = false, listClassName }: {
  load: (offset: number) => Promise<Page<T>>
  render: (item: T) => ReactNode
  empty: string
  countLabel?: string
  interactive?: boolean
  listClassName?: string
}) {
  const [request, setRequest] = useState({ offset: 0 })
  const [page, setPage] = useState<Page<T>>({ items: [], next: 0 })
  const [pending, setPending] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    load(request.offset).then(
      received => {
        if (!current) return
        setPage(previous => ({ ...received, items: request.offset ? [...previous.items, ...received.items] : received.items }))
        setPending(false)
      },
      failure => {
        if (!current) return
        setError(errorMessage(failure))
        setPending(false)
      },
    )
    return () => { current = false }
  }, [load, request])

  function more(offset: number) {
    setError('')
    setPending(true)
    setRequest({ offset })
  }

  return <>
    {countLabel && page.count != null && <p className="muted">{page.count} {countLabel}</p>}
    {page.items.length > 0 && <ul className={listClassName ?? (interactive ? 'choices' : 'record-list')}>{page.items.map(render)}</ul>}
    {pending && <Notice>Yükleniyor…</Notice>}
    {error && <><Notice error>{error}</Notice><button type="button" className="secondary" onClick={() => more(request.offset)}>Tekrar dene</button></>}
    {!pending && !error && page.items.length === 0 && <Notice>{empty}</Notice>}
    {!pending && !error && page.next !== null && <button type="button" className="secondary more" onClick={() => more(page.next!)}>Daha fazla yükle</button>}
  </>
}

export function Search({ label, value, setValue }: { label: string; value: string; setValue: (value: string) => void }) {
  return <Field label={label} type="search" value={value} onChange={event => setValue(event.target.value)} />
}

export function showingPath(showing: Pick<Showing, 'id' | 'tarih'>) {
  return '/gosterim/' + showing.id + '?' + new URLSearchParams({ tarih: showing.tarih })
}

export function ShowingRow({ showing, context }: {
  showing: Showing & { benim?: boolean }; context: 'customer' | 'property' | 'today'
}) {
  const property = showing.portfoy ? listingTitle(showing.portfoy.baslik) : showing.disaridan_adres ?? 'Portföy'
  return <li><Link className="record history" to={showingPath(showing)}>
    <time dateTime={showing.tarih}>{displayDate(showing.tarih)}</time>
    <div>
      <strong>{context === 'property' ? showing.musteri?.ad_soyad ?? 'Müşteri' : property}</strong>
      {context === 'today' && showing.musteri && <p>{showing.musteri.ad_soyad}</p>}
      <p className="muted">{showing.danisman?.ad_soyad && showing.danisman.ad_soyad + ' · '}{showing.ilgi}/5 ilgi · {outcomes[showing.sonuc]}</p>
      {showing.notlar && <p>{showing.notlar}</p>}
      {showing.musteri_yorumu && <p>Müşteri yorumu: {showing.musteri_yorumu}</p>}
      {showing.takip_tarihi && <p>Takip: {displayDate(showing.takip_tarihi)}</p>}
    </div>
    <span className="secondary">{showing.benim === false ? 'Özeti gör' : 'Düzenle'}</span>
  </Link></li>
}

export function Details({ entries }: { entries: [string, ReactNode][] }) {
  return <dl className="details">{entries.filter(([, value]) => value !== null && value !== undefined && value !== '').map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>,
  )}</dl>
}

export function useSave() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<void>) {
    setError('')
    setBusy(true)
    try { await action() } catch (failure) { setError(errorMessage(failure)) } finally { setBusy(false) }
  }
  return { busy, error, run }
}

export function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  const data = new FormData(event.currentTarget)
  return {
    text: (name: string) => String(data.get(name) ?? '').trim(),
    optional: (name: string) => String(data.get(name) ?? '').trim() || null,
    number: (name: string) => data.get(name) ? Number(data.get(name)) : null,
  }
}

export function ChoiceGroup({ legend, items, selected, choose, segment = false, invalid }: { legend: string; items: Record<string, string>; selected: string; choose: (value: string) => void; segment?: boolean; invalid?: boolean }) {
  const name = useId()
  return <fieldset aria-invalid={invalid || undefined}><legend>{legend}</legend><div className={segment ? 'segment' : 'chips'}>{Object.entries(items).map(([value, label]) =>
    <label className="chip" key={value}>
      <input type="radio" name={name} value={value} checked={selected === value} onChange={() => choose(value)} />
      <span>{label}</span>
    </label>,
  )}</div></fieldset>
}


export function SelectionSheet({ title, open, onClose, children, fullHeight = false }: {
  fullHeight?: boolean
  title: string
  open: boolean
  onClose: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useLayoutEffect(() => {
    const element = dialog.current
    if (!open || !element) return
    const { scrollX, scrollY } = window
    const body = document.body
    body.style.setProperty('--sheet-scroll-top', `-${scrollY}px`)
    body.classList.add('sheet-scroll-lock')
    element.showModal()
    return () => {
      if (element.open) element.close()
      body.classList.remove('sheet-scroll-lock')
      body.style.removeProperty('--sheet-scroll-top')
      window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' })
    }
  }, [open])

  return <dialog ref={dialog} className={fullHeight ? 'selection-sheet property-picker-sheet' : 'selection-sheet'} aria-labelledby={titleId} onClose={onClose}>
    <div className="selection-sheet-heading">
      <h2 id={titleId}>{title}</h2>
      <button type="button" className="secondary" onClick={onClose}>Kapat</button>
    </div>
    {open && children}
  </dialog>
}
