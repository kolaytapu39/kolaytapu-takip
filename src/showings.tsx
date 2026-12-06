import { useCallback, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import * as api from './lib/api'
import { day, displayDate, listingTitle, localDateTime, money, outcomes, phoneMask, propertyStatuses } from './lib/format'
import { ChoiceGroup, Details, Field, formValues, Heading, Notice, PagedList, PhoneField, Search, SelectionSheet, ShowingRow, useQuery, useSave } from './components'
import { PropertyCover } from './property-card'
import { MyPerformance } from './dashboard'
import { CalendarTodayCard } from './calendar'
import { DeleteButton } from './records'
import { FollowUpCard } from './follow-ups'
import { WhatsAppButton } from './whatsapp'
import type { OfficeShowing, Profile, Showing, ShowingPropertySort, Outcome } from './types'

export function DailyActivity({ profile, today, refreshCount }: {
  profile: Profile; today: string; refreshCount: () => void
}) {
  const load = useCallback((offset: number) => api.myTodayShowings(profile.id, offset), [profile.id])
  return <details className="panel daily-activity"><summary>Bugünkü ofis işleri</summary>
    <FollowUpCard profile={profile} today={today} refreshCount={refreshCount} />
    <CalendarTodayCard />
    {profile.rol === 'broker' ? <Link className="secondary" to="/pano">Ofis panosunu aç</Link> : <MyPerformance advisor={profile.id} />}
    <section><h2>Bugünkü gösterimlerim</h2>
      <PagedList key={today} load={load} empty="Bugün için gösterim kaydı yok." render={showing => <ShowingRow key={showing.id} showing={showing} context="today" />} />
    </section>
  </details>
}

export function ShowingSaved({ profile }: { profile: Profile }) {
  const { id } = useParams()
  const load = useCallback(async () => {
    if (!id) throw new Error('Gösterim bulunamadı.')
    const showing = await api.getShowing(id, profile.id)
    if (!showing) throw new Error('Gösterim bulunamadı veya erişim izniniz yok.')
    return api.getWhatsAppContact(showing.musteri_id)
  }, [id, profile.id])
  const { data: contact, error } = useQuery(load)
  return <>
    <Heading title="Gösterim kaydedildi" />
    <section className="panel">
      {error && <Notice error>{error}</Notice>}
      {contact === undefined && !error && <Notice>Yükleniyor…</Notice>}
      {contact && <p>{contact.ad_soyad}</p>}
      <div className="actions">
        {contact && <WhatsAppButton contact={contact} advisorName={profile.ad_soyad} />}
        <Link className="primary" to="/">Görevlere dön</Link>
      </div>
    </section>
  </>
}

export function ShowingPage({ profile }: { profile: Profile }) {
  const { id } = useParams()
  return id ? <ExistingShowing key={id} id={id} profile={profile} /> : <ShowingForm key="new" profile={profile} />
}

function ExistingShowing({ id, profile }: { id: string; profile: Profile }) {
  const [params] = useSearchParams()
  const timestamp = params.get('tarih')
  const load = useCallback(async () => {
    const owned = await api.getShowing(id, profile.id)
    if (owned) return { owned, summary: null }
    return { owned: null, summary: await api.getOfficeShowing(id, timestamp) }
  }, [id, profile.id, timestamp])
  const { data, error } = useQuery(load)
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Gösterim yükleniyor…'}</Notice>
  if (!data.owned) return <ShowingSummary row={data.summary} />
  return <>
    <ShowingForm row={data.owned} profile={profile} />
    {profile.rol === 'broker' && <DeleteButton table="gosterimler" id={id} path="/" />}
  </>
}

function ShowingSummary({ row }: { row: OfficeShowing }) {
  return <>
    <Heading title="Gösterim özeti" />
    <section className="panel">
      <Details entries={[
        ['Tarih ve saat', displayDate(row.tarih)],
        ['Danışman', row.danisman?.ad_soyad],
        ['Müşteri', row.musteri?.ad_soyad],
        ['Portföy', row.portfoy && listingTitle(row.portfoy.baslik)],
        ['Mahalle', row.portfoy?.mahalle],
        ['Ofis dışı adres', row.disaridan_adres],
        ['İlgi', row.ilgi + '/5'],
        ['Sonuç', outcomes[row.sonuc]],
        ['Teklif tutarı', row.teklif_tutari === null ? null : money(row.teklif_tutari)],
        ['Müşteri yorumu', row.musteri_yorumu],
        ['Takip tarihi', row.takip_tarihi && displayDate(row.takip_tarihi)],
        ['Notlar', row.notlar],
      ]} />
    </section>
  </>
}

interface Selection { id: string; label: string; cover?: string | null; meta?: string }

function ShowingForm({ row, profile }: { row?: Showing; profile: Profile }) {
  const [propertyPickerOpen, setPropertyPickerOpen] = useState(false)
  const [customerPickerOpen, setCustomerPickerOpen] = useState(false)
  const openPropertyPicker = () => setPropertyPickerOpen(true)
  const openCustomerPicker = () => setCustomerPickerOpen(true)
  const navigate = useNavigate()
  const save = useSave()
  const [locationMode, setLocationMode] = useState(row && !row.portfoy_id ? 'outside' : 'portfolio')
  const [customerMode, setCustomerMode] = useState('existing')
  const [property, setProperty] = useState<Selection | null>(() => row?.portfoy_id ? { id: row.portfoy_id, label: listingTitle(row.portfoy?.baslik ?? 'Seçili portföy') } : null)
  const [customer, setCustomer] = useState<Selection | null>(() => row ? { id: row.musteri_id, label: row.musteri?.ad_soyad ?? 'Seçili müşteri' } : null)
  const [interest, setInterest] = useState(String(row?.ilgi ?? 3))
  const [outcome, setOutcome] = useState<Outcome>(row?.sonuc ?? 'dusunuyor')
  const [reminder, setReminder] = useState(Boolean(row?.takip_tarihi))
  const [preset, setPreset] = useState(row?.takip_tarihi ? 'custom' : '')
  const [followUp, setFollowUp] = useState(row?.takip_tarihi ?? '')

  function submit(event: FormEvent<HTMLFormElement>) {
    const form = event.currentTarget
    const v = formValues(event)
    void save.run(async () => {
      if (locationMode === 'portfolio' && !property) throw new Error('Bir portföy seçin.')
      if (locationMode === 'outside' && !v.text('disaridan_adres')) throw new Error('Ofis dışı adresi girin.')
      if (customerMode === 'existing' && !customer) throw new Error('Bir müşteri seçin.')
      if (reminder && !followUp) throw new Error('Hatırlatma için tarih seçin.')
      const date = new Date(v.text('tarih') + ':00+03:00')
      if (!Number.isFinite(date.valueOf())) {
        form.querySelector('details')?.setAttribute('open', '')
        throw new Error('Geçerli bir tarih ve saat girin.')
      }
      let selectedCustomer = customer
      if (customerMode === 'new') {
        const name = v.text('ad_soyad')
        if (!name) throw new Error('Müşterinin adını girin.')
        const { id } = await api.saveCustomer({ ad_soyad: name, telefon: v.text('telefon') })
        selectedCustomer = { id, label: name }
        setCustomer(selectedCustomer)
        setCustomerMode('existing')
      }
      const { id } = await api.saveShowing({
        musteri_id: selectedCustomer!.id, portfoy_id: locationMode === 'portfolio' ? property!.id : null,
        disaridan_adres: v.optional('disaridan_adres'), tarih: date.toISOString(), ilgi: Number(interest), sonuc: outcome,
        musteri_yorumu: v.optional('musteri_yorumu'), teklif_tutari: v.number('teklif_tutari'), takip_tarihi: reminder ? followUp : null,
        notlar: v.optional('notlar'),
      }, row?.id)
      navigate(`/gosterim/${id}/kaydedildi`, { replace: true })
    })
  }

  return <>
    <Heading title={row ? 'Gösterimi düzenle' : 'Gösterim ekle'} context={row ? displayDate(row.tarih) : undefined} />
    <form className="form" onSubmit={submit}>
      <section className="panel form">
        <ChoiceGroup legend="Müşteri" items={{ existing: 'Kayıtlı müşteri', new: 'Yeni müşteri' }} selected={customerMode} choose={setCustomerMode} />
        {customerMode === 'new' ? <>
          <Field label="Ad soyad" name="ad_soyad" required /><PhoneField required />
        </> : customer ? <SelectionLabel selection={customer} change={openCustomerPicker} /> :
          <button type="button" className="secondary justify-self-start" aria-haspopup="dialog" onClick={openCustomerPicker}>Müşteri seç</button>}
      </section>
      <section className="panel form">
        {property && locationMode === 'portfolio' ? <h2>Gösterilen ev</h2>
          : <ChoiceGroup legend="Gösterilen ev" items={{ portfolio: 'Portföy', outside: 'Ofis dışı ev' }}
            selected={locationMode} choose={setLocationMode} segment />}
        {locationMode === 'outside' ? <Field label="Ofis dışı adres" name="disaridan_adres" defaultValue={row?.disaridan_adres ?? ''} required /> :
          property ? <SelectionLabel selection={property} property change={openPropertyPicker} /> :
            <button type="button" className="secondary justify-self-start" aria-haspopup="dialog" onClick={openPropertyPicker}>Portföy seç</button>}
      </section>
      <section className="panel form">
        <ChoiceGroup legend="Müşterinin ilgisi" items={{ 1: 'Yok', 2: 'Az', 3: 'Orta', 4: 'İyi', 5: 'Çok' }} segment selected={interest} choose={setInterest} />
        <ChoiceGroup legend="Sonuç" items={outcomes} selected={outcome} choose={value => setOutcome(value as Outcome)} />
        {outcome === 'teklif_verdi' && <Field label="Teklif tutarı (TL)" name="teklif_tutari" type="number" min="0" step="any" defaultValue={row?.teklif_tutari ?? ''} />}
        <label>Not (isteğe bağlı)<textarea name="notlar" defaultValue={row?.notlar ?? ''} /></label>
        <details className="form">
          <summary>+ Ayrıntılar</summary>
          <label>Müşteri yorumu<textarea name="musteri_yorumu" defaultValue={row?.musteri_yorumu ?? ''} /></label>
          <Field label="Gösterim tarihi ve saati (Türkiye)" name="tarih" type="datetime-local" defaultValue={localDateTime(row ? new Date(row.tarih) : undefined)} />
        </details>
        <label className="switch-label"><input type="checkbox" role="switch" checked={reminder}
          onChange={event => setReminder(event.target.checked)} />{row ? 'Müşteri takibini planla' : 'Görev olarak hatırlat'}</label>
        {reminder && <>
          <ChoiceGroup legend="Hatırlatma zamanı" items={{ tomorrow: 'Yarın', three: '3 gün sonra', week: '1 hafta', custom: 'Tarih seç' }}
            selected={preset} choose={value => {
              setPreset(value)
              const offsets: Record<string, number> = { tomorrow: 1, three: 3, week: 7 }
              setFollowUp(value === 'custom' ? '' : day(offsets[value]))
            }} />
          {preset === 'custom' && <Field label="Takip tarihi" type="date" required value={followUp}
            onChange={event => setFollowUp(event.target.value)} />}
        </>}
      </section>
      {save.error && <Notice error>{save.error}</Notice>}
      <div className="save-bar"><button className="primary" disabled={save.busy}>{save.busy ? 'Kaydediliyor…' : 'Gösterimi kaydet'}</button></div>
    </form>
    <SelectionSheet title="Ev seç" fullHeight open={propertyPickerOpen} onClose={() => setPropertyPickerOpen(false)}>
      <ShowingPropertyOptions profile={profile} select={selection => {
        setProperty(selection)
        setPropertyPickerOpen(false)
      }} />
    </SelectionSheet>
    <SelectionSheet title="Müşteri seç" open={customerPickerOpen} onClose={() => setCustomerPickerOpen(false)}>
      <ShowingCustomerOptions select={selection => {
        setCustomer(selection)
        setCustomerPickerOpen(false)
      }} />
    </SelectionSheet>
  </>
}

const propertySorts = {
  'price-asc': { short: 'Fiyat ↑', label: 'Fiyat artan' },
  'price-desc': { short: 'Fiyat ↓', label: 'Fiyat azalan' },
  newest: { short: 'En yeni', label: 'En yeni' },
} satisfies Record<ShowingPropertySort, { short: string; label: string }>

function propertyPickerPreference(key: string, fallback: string) {
  try {
    return localStorage.getItem(key) || fallback
  } catch {
    return fallback
  }
}

function ShowingCustomerOptions({ select }: { select: (selection: Selection) => void }) {
  const [search, setSearch] = useState('')
  const load = useCallback((offset: number) => api.customers({ search }, offset), [search])
  return <>
    <div className="selection-sheet-filters">
      <Search label="Müşteri adı veya telefonu ara" value={search} setValue={setSearch} />
    </div>
    <div className="selection-sheet-scroll" key={search}>
      <PagedList interactive load={load} empty="Müşteri bulunamadı." render={item =>
        <li key={item.id}><button type="button" onClick={() => select({ id: item.id, label: item.ad_soyad })}>
          <span className="selection-sheet-text"><strong>{item.ad_soyad}</strong><small>{phoneMask(item.telefon)}</small></span>
        </button></li>
      } />
    </div>
  </>
}

function ShowingPropertyOptions({ profile, select }: { profile: Profile; select: (selection: Selection) => void }) {
  const prefix = 'kolaytapu:gosterim-portfoy:' + profile.id + ':'
  const [advisor, setAdvisor] = useState(() => propertyPickerPreference(prefix + 'advisor', 'mine'))
  const [sort, setSort] = useState<ShowingPropertySort>(() => {
    const saved = propertyPickerPreference(prefix + 'sort', 'newest')
    return saved === 'price-asc' || saved === 'price-desc' ? saved : 'newest'
  })
  const [search, setSearch] = useState('')
  const [sold, setSold] = useState(false)
  const { data: advisors, error } = useQuery(api.advisors)
  const names = Object.fromEntries((advisors ?? []).filter(row => row.id !== profile.id).map(row => [row.id, row.ad_soyad]))
  const selectedAdvisor = advisor === 'all' || Object.hasOwn(names, advisor) ? advisor : 'mine'
  const advisorId = selectedAdvisor === 'all' ? null : selectedAdvisor === 'mine' ? profile.id : selectedAdvisor
  const load = useCallback((offset: number) => api.showingProperties({ advisor: advisorId, search, sort, sold }, offset),
    [advisorId, search, sort, sold])

  function remember(key: string, value: string) {
    try {
      localStorage.setItem(prefix + key, value)
    } catch {
      // Seçim, cihazda depolama kullanılamadığında da oturum boyunca çalışır.
    }
  }

  return <>
    <div className="selection-sheet-filters property-picker-filters">
      <div className="property-picker-toolbar">
        <input type="search" aria-label="Portföy no, başlık veya mahalle ara" placeholder="Portföy ara"
          value={search} onChange={event => setSearch(event.currentTarget.value)} />
        <PropertySortControl sort={sort} choose={value => { setSort(value); remember('sort', value) }} />
      </div>
      <div className="showing-property-advisors">
        <ChoiceGroup legend="Danışman" items={{ mine: profile.ad_soyad, ...names, all: 'Tümü' }} selected={selectedAdvisor}
          choose={value => { setAdvisor(value); remember('advisor', value) }} />
      </div>
    </div>
    <div className="selection-sheet-scroll">
      {error && <Notice error>{error}</Notice>}
      <PagedList key={JSON.stringify([advisorId, search, sort, sold])} interactive load={load}
        empty="Portföy bulunamadı." render={row => {
          const cover = row.kapak_yolu
          const label = listingTitle(row.baslik)
          const name = (row.sorumlu_id === profile.id ? profile.ad_soyad : names[row.sorumlu_id ?? ''])
            ?? row.ilan_danisman_adi ?? 'Danışman atanmamış'
          const meta = [row.portfoy_no, row.fiyat === null ? 'Fiyat belirtilmemiş' : money(row.fiyat), name, row.durum !== 'aktif' ? propertyStatuses[row.durum] : null].filter(Boolean).join(' · ')
          return <li key={row.id}><button type="button" onClick={() => select({ id: row.id, label, cover, meta })}>
            <span className={'showing-property-option' + (row.durum === 'aktif' ? '' : ' is-closed')}>
              <PropertyCover path={cover} />
              <span className="selection-sheet-text"><strong>{label}</strong><small className="muted">{meta}</small></span>
            </span>
          </button></li>
        }} />
      <label className="switch-label"><input type="checkbox" role="switch" checked={sold}
        onChange={event => setSold(event.target.checked)} />Satılanları da göster</label>
    </div>
  </>
}

function PropertySortControl({ sort, choose }: { sort: ShowingPropertySort; choose: (sort: ShowingPropertySort) => void }) {
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  return <div className="property-picker-sort"
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || !open) return
      event.preventDefault()
      setOpen(false)
      trigger.current?.focus()
    }}>
    <button type="button" ref={trigger} className="secondary" aria-label={'Sırala · ' + propertySorts[sort].short}
      aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span aria-hidden="true">⇅</span> {propertySorts[sort].short}
    </button>
    {open && <div className="property-picker-sort-options" role="group" aria-label="Sıralama seçenekleri">
      {(Object.keys(propertySorts) as ShowingPropertySort[]).map(value =>
        <button type="button" key={value} aria-pressed={value === sort} onClick={() => {
          choose(value)
          setOpen(false)
          trigger.current?.focus()
        }}>{propertySorts[value].label}{value === sort && <span aria-hidden="true">✓</span>}</button>
      )}
    </div>}
  </div>
}

function SelectionLabel({ selection, change, property = false }: {
  selection: Selection; change: () => void; property?: boolean
}) {
  return <div className="selection">
    {property ? <PropertyCover path={selection.cover} /> : <span className="avatar" aria-hidden="true">
      {selection.label.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('tr')}
    </span>}
    <span><strong>{selection.label}</strong>{selection.meta && <small className="muted">{selection.meta}</small>}</span>
    <button type="button" className="secondary" aria-haspopup="dialog" onClick={change}>Değiştir</button>
  </div>
}
