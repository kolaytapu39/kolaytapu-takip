import { useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import * as api from './lib/api'
import { day, displayDate, listingTitle, localDateTime, money, outcomes, phoneMask } from './lib/format'
import { ChoiceGroup, Details, Field, formValues, Heading, Notice, PagedList, PhoneField, Search, ShowingRow, useQuery, useSave } from './components'
import { PropertyCardContent, propertyAdvisor } from './property-card'
import { MyPerformance } from './dashboard'
import { CalendarTodayCard } from './calendar'
import { DeleteButton } from './records'
import { TodayTasks } from './tasks'
import { FollowUpCard } from './follow-ups'
import { WhatsAppButton } from './whatsapp'
import type { OfficeShowing, Profile, Showing, Outcome } from './types'

export function Today({ profile, today, tomorrowCount, refreshCount }: {
  profile: Profile; today: string; tomorrowCount: number | null; refreshCount: () => void
}) {
  const load = useCallback((offset: number) => api.myTodayShowings(profile.id, offset), [profile.id])
  return <>
    <FollowUpCard profile={profile} today={today} refreshCount={refreshCount} />
    <TodayTasks advisor={profile.id} today={today} tomorrowCount={tomorrowCount} refreshCount={refreshCount} />
    <CalendarTodayCard />
    <Heading title="Bugün"><Link className="primary" to="/gosterim/yeni">+ Gösterim ekle</Link></Heading>
    <p className="muted today-date">{displayDate(today)}</p>
    {profile.rol === 'broker' ? <Link className="secondary" to="/pano">Ofis panosunu aç</Link> : <MyPerformance advisor={profile.id} />}
    <section><h2>Bugünkü gösterimlerim</h2>
      <PagedList key={today} load={load} empty="Bugün için gösterim kaydı yok." render={showing => <ShowingRow key={showing.id} showing={showing} context="today" />} />
    </section>
  </>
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
        <Link className="primary" to="/">Bugün’e dön</Link>
      </div>
    </section>
  </>
}

export function ShowingPage({ profile }: { profile: Profile }) {
  const { id } = useParams()
  return id ? <ExistingShowing key={id} id={id} profile={profile} /> : <ShowingForm key="new" />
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
    <ShowingForm row={data.owned} />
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

interface Selection { id: string; label: string }

function ShowingForm({ row }: { row?: Showing }) {
  const navigate = useNavigate()
  const save = useSave()
  const [locationMode, setLocationMode] = useState(row && !row.portfoy_id ? 'outside' : 'portfolio')
  const [customerMode, setCustomerMode] = useState('existing')
  const [property, setProperty] = useState<Selection | null>(() => row?.portfoy_id ? { id: row.portfoy_id, label: listingTitle(row.portfoy?.baslik ?? 'Seçili portföy') } : null)
  const [customer, setCustomer] = useState<Selection | null>(() => row ? { id: row.musteri_id, label: row.musteri?.ad_soyad ?? 'Seçili müşteri' } : null)
  const [propertySearch, setPropertySearch] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [interest, setInterest] = useState(String(row?.ilgi ?? 3))
  const [outcome, setOutcome] = useState<Outcome>(row?.sonuc ?? 'dusunuyor')
  const [followUp, setFollowUp] = useState(() => row ? row.takip_tarihi ?? '' : day(2))
  const { data: advisors, error: advisorError } = useQuery(api.advisors)
  const loadProperties = useCallback((offset: number) => api.properties({ search: propertySearch }, offset), [propertySearch])
  const loadCustomers = useCallback((offset: number) => api.customers({ search: customerSearch }, offset), [customerSearch])

  function submit(event: FormEvent<HTMLFormElement>) {
    const v = formValues(event)
    void save.run(async () => {
      if (locationMode === 'portfolio' && !property) throw new Error('Bir portföy seçin.')
      if (locationMode === 'outside' && !v.text('disaridan_adres')) throw new Error('Ofis dışı adresi girin.')
      if (customerMode === 'existing' && !customer) throw new Error('Bir müşteri seçin.')
      const date = new Date(v.text('tarih') + ':00+03:00')
      if (!Number.isFinite(date.valueOf())) throw new Error('Geçerli bir tarih ve saat girin.')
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
        musteri_yorumu: v.optional('musteri_yorumu'), teklif_tutari: v.number('teklif_tutari'), takip_tarihi: followUp || null,
        notlar: v.optional('notlar'),
      }, row?.id)
      navigate(`/gosterim/${id}/kaydedildi`, { replace: true })
    })
  }

  return <>
    <Heading title={row ? 'Gösterimi düzenle' : 'Gösterim ekle'} />
    <form className="form" onSubmit={submit}>
      <section className="panel form">
        <ChoiceGroup legend="Gösterilen yer" items={{ portfolio: 'Portföy', outside: 'Ofis dışı ev' }} selected={locationMode} choose={setLocationMode} />
        {locationMode === 'outside' ? <Field label="Ofis dışı adres" name="disaridan_adres" defaultValue={row?.disaridan_adres ?? ''} required /> :
          property ? <SelectionLabel selection={property} clear={() => setProperty(null)} /> : <>
            {advisorError && <Notice error>{advisorError}</Notice>}
            <Search label="Portföy no, başlık veya mahalle ara" value={propertySearch} setValue={setPropertySearch} />
            <PagedList key={propertySearch} interactive load={loadProperties} empty="Portföy bulunamadı." render={item =>
              <li key={item.id}><button type="button" onClick={() => setProperty({ id: item.id, label: listingTitle(item.baslik) })}>
                <PropertyCardContent row={item} advisor={propertyAdvisor(item, advisors)} />
              </button></li>
            } />
          </>}
      </section>
      <section className="panel form">
        <ChoiceGroup legend="Müşteri" items={{ existing: 'Kayıtlı müşteri', new: 'Yeni müşteri' }} selected={customerMode} choose={setCustomerMode} />
        {customerMode === 'new' ? <>
          <Field label="Ad soyad" name="ad_soyad" required /><PhoneField required />
        </> : customer ? <SelectionLabel selection={customer} clear={() => setCustomer(null)} /> : <>
          <Search label="Müşteri adı veya telefonu ara" value={customerSearch} setValue={setCustomerSearch} />
          <PagedList key={customerSearch} interactive load={loadCustomers} empty="Müşteri bulunamadı." render={item =>
            <li key={item.id}><button type="button" onClick={() => setCustomer({ id: item.id, label: item.ad_soyad })}>
              <strong>{item.ad_soyad}</strong><span>{phoneMask(item.telefon)}</span>
            </button></li>
          } />
        </>}
      </section>
      <section className="panel form">
        <ChoiceGroup legend="İlgi düzeyi" items={{ 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }} selected={interest} choose={setInterest} />
        <ChoiceGroup legend="Sonuç" items={outcomes} selected={outcome} choose={value => setOutcome(value as Outcome)} />
        {outcome === 'teklif_verdi' && <Field label="Teklif tutarı (TL)" name="teklif_tutari" type="number" min="0" step="any" defaultValue={row?.teklif_tutari ?? ''} />}
        <label>Müşteri yorumu<textarea name="musteri_yorumu" defaultValue={row?.musteri_yorumu ?? ''} /></label>
        <label>Notlar<textarea name="notlar" defaultValue={row?.notlar ?? ''} /></label>
        <div className="fields">
          <Field label="Gösterim tarihi ve saati (Türkiye)" name="tarih" type="datetime-local" required defaultValue={localDateTime(row ? new Date(row.tarih) : undefined)} />
          <Field label="Takip tarihi" type="date" value={followUp} onChange={event => setFollowUp(event.target.value)} />
        </div>
        <div className="chips">{[[1, 'Yarın'], [3, '3 gün'], [7, '1 hafta']].map(([offset, label]) =>
          <button type="button" key={offset} className="secondary" onClick={() => setFollowUp(day(Number(offset)))}>{label}</button>,
        )}</div>
      </section>
      {save.error && <Notice error>{save.error}</Notice>}
      <button className="primary" disabled={save.busy}>{save.busy ? 'Kaydediliyor…' : 'Gösterimi kaydet'}</button>
    </form>
  </>
}

function SelectionLabel({ selection, clear }: { selection: Selection; clear: () => void }) {
  return <div className="selection"><strong>{selection.label}</strong><button type="button" className="secondary" onClick={clear}>Değiştir</button></div>
}
