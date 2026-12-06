import { WhatsAppButton } from './whatsapp'
import { useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import * as api from './lib/api'
import {
  categories, customerOperations, customerStatuses, displayDate, interests, listingTitle, money, phoneLinkNumber, phoneMask,
  propertyOperations, propertyStatuses, requiredPhone, sources,
} from './lib/format'
import { Details, Field, formValues, Heading, Notice, PagedList, PhoneField, Search, Select, ShowingRow, useQuery, useSave } from './components'
import { PropertyAdvisorBadge, PropertyCardContent, PropertyCover, PropertyPrice, propertyAdvisor } from './property-card'
import { MatchingCustomers, OfficeCustomers, RecentCustomers } from './office-customers'
import type { Customer, Filters, Profile, Property, PropertyOwner } from './types'

function useFilters() {
  const [filters, setFilters] = useState<Filters>({})
  const change = (name: keyof Filters) => (value: string) => setFilters(previous => ({ ...previous, [name]: value }))
  const select = (name: keyof Filters) => (event: React.ChangeEvent<HTMLSelectElement>) => change(name)(event.target.value)
  return { filters, change, select }
}

export function Properties() {
  const { filters, change, select } = useFilters()
  const { data: advisors, error } = useQuery(api.advisors)
  const { data: listingFilters, error: listingFilterError } = useQuery(api.sahibindenFilterValues)
  const advisorNames = new Set([...(advisors ?? []).map(row => row.ad_soyad), ...(listingFilters?.names ?? [])])
  const filterAdvisors = filters.advisor ? advisors : undefined
  const load = useCallback((offset: number) => api.properties(filters, offset, filters.advisor
    ? row => propertyAdvisor(row, filterAdvisors) === filters.advisor
    : undefined), [filters, filterAdvisors])
  return <>
    <Heading title="Portföyler"><Link className="primary" to="/portfoyler/yeni">+ Portföy ekle</Link></Heading>
    <div className="panel filters">
      <Search label="No, başlık veya mahalle ara" value={filters.search ?? ''} setValue={change('search')} />
      <Select label="Kategori" options={{ '': 'Tümü', ...categories }} onChange={select('category')} />
      <Select label="İşlem" options={{ '': 'Tümü', ...propertyOperations }} onChange={select('operation')} />
      <Select label="Durum" options={{ '': 'Tümü', ...propertyStatuses }} onChange={select('status')} />
      <Select label="Danışman" options={{ '': 'Tümü', ...Object.fromEntries(
        [...advisorNames].sort((a, b) => a.localeCompare(b, 'tr')).map(name => [name, name]),
      ) }} onChange={select('advisor')} />
      {error && <Notice error>{error}</Notice>}
      {listingFilterError && <Notice error>{listingFilterError}</Notice>}
    </div>
    <PagedList key={JSON.stringify(filters)} load={load} empty="Portföy bulunamadı." render={row =>
      <li key={row.id}><Link className="record record-link" to={'/portfoyler/' + row.id}>
        <PropertyCardContent row={row} advisor={propertyAdvisor(row, advisors)} />
      </Link></li>
    } />
  </>
}

export function Customers({ profile }: { profile: Profile }) {
  const [params] = useSearchParams()
  const scope = params.get('sekme') ?? 'son'
  const scopes = { son: 'Son gösterilen', benim: 'Benim', ofis: 'Ofis' }
  return <>
    <Heading title="Müşteriler"><Link className="secondary" to="/musteriler/yeni">+ Yeni</Link></Heading>
    <nav className="customer-tabs" aria-label="Müşteri listeleri">
      {Object.entries(scopes).map(([key, label]) => <Link key={key} aria-current={scope === key ? 'page' : undefined}
        to={key === 'son' ? '/musteriler' : '/musteriler?sekme=' + key}>{label}</Link>)}
    </nav>
    {scope === 'ofis' ? <OfficeCustomers broker={profile.rol === 'broker'} />
      : scope === 'benim' ? <MyCustomers advisor={profile.id} /> : <RecentCustomers />}
  </>
}

function MyCustomers({ advisor }: { advisor: string }) {
  const { filters, change, select } = useFilters()
  const load = useCallback((offset: number) => api.customers({ ...filters, advisor }, offset), [filters, advisor])
  return <>
    <div className="panel filters">
      <Search label="Ad veya telefon ara" value={filters.search ?? ''} setValue={change('search')} />
      <Select label="Sıcaklık" options={{ '': 'Tümü', ...interests }} onChange={select('interest')} />
      <Select label="Durum" options={{ '': 'Tümü', ...customerStatuses }} onChange={select('status')} />
      <Select label="Takip" options={{ '': 'Tümü', overdue: 'Takibi geçmiş' }} onChange={select('overdue')} />
    </div>
    <PagedList key={JSON.stringify(filters)} load={load} empty="Müşteri bulunamadı." render={row =>
      <li key={row.id}><Link className="record record-link" to={'/musteriler/' + row.id}>
        <strong>{row.ad_soyad}</strong>
        <span>{phoneMask(row.telefon)}</span>
        <span className="muted">{customerStatuses[row.durum]}{row.sicaklik && ' · ' + interests[row.sicaklik]}</span>
      </Link></li>
    } />
  </>
}

export function PropertyPage({ edit = false, profile }: { edit?: boolean; profile: Profile }) {
  const { id } = useParams()
  if (!id) return <PropertyForm profile={profile} />
  return <PropertyRecord key={id + edit} id={id} edit={edit} profile={profile} />
}

function PropertyRecord({ id, edit, profile }: { id: string; edit: boolean; profile: Profile }) {
  const load = useCallback(() => api.getProperty(id), [id])
  const history = useCallback((offset: number) => api.officeShowings({ property: id }, offset), [id])
  const { data, error } = useQuery(load)
  const { data: advisors, error: advisorError } = useQuery(api.advisors)
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Portföy yükleniyor…'}</Notice>
  const { property: row, owner } = data
  const canEdit = profile.rol === 'broker' || row.sorumlu_id === profile.id
  if (edit) return canEdit ? <PropertyForm profile={profile} row={row} owner={owner} /> : <Notice error>Düzenleme izniniz yok.</Notice>
  const listing = row.ilan_linki && /^https?:\/\//i.test(row.ilan_linki) ? row.ilan_linki : null
  return <>
    <Link className="back" to="/portfoyler">← Portföyler</Link>
    <Heading title={listingTitle(row.baslik)}>{canEdit && <Link className="secondary" to={'/portfoyler/' + id + '/duzenle'}>Düzenle</Link>}</Heading>
    <section className="panel">
      <PropertyCover large path={row.sahibinden_ilanlar?.kapak_yolu} />
      <div className="property-summary">
        <PropertyPrice row={row} />
        <PropertyAdvisorBadge name={propertyAdvisor(row, advisors)} />
      </div>
      {advisorError && <Notice error>{advisorError}</Notice>}
    </section>
    <section className="panel">
      <Details entries={[
        ['Portföy no', row.portfoy_no], ['Kategori', categories[row.kategori]], ['İşlem', propertyOperations[row.islem_tipi]],
        ['Durum', propertyStatuses[row.durum]], ['Mahalle', row.mahalle], ['Adres', row.adres], ['Ada / parsel', row.ada_parsel],
        ['Alan', row.m2 !== null ? row.m2 + ' m²' : null],
        ['Oda sayısı', row.oda_sayisi], ['İlan', listing && <a href={listing} target="_blank" rel="noreferrer">İlanı aç</a>],
        ['Mal sahibi', owner?.mal_sahibi_ad], ['Mal sahibi telefonu', owner?.mal_sahibi_tel ? phoneMask(owner.mal_sahibi_tel) : null], ['Notlar', row.notlar],
      ]} />
    </section>
    <MatchingCustomers property={row} broker={profile.rol === 'broker'} />
    <section><h2>Bu evi gezen müşteriler</h2>
      <PagedList load={history} countLabel="gösterim" empty="Bu portföy için henüz gösterim kaydı yok." render={showing =>
        <ShowingRow key={showing.id} showing={showing} context="property" />} />
    </section>
    {profile.rol === 'broker' && <DeleteButton table="portfoyler" id={id} path="/portfoyler" />}
  </>
}

function PropertyForm({ row, owner, profile }: { row?: Property; owner?: PropertyOwner | null; profile: Profile }) {
  const navigate = useNavigate()
  const save = useSave()
  const { data: advisors, error: advisorsError } = useQuery(api.advisors)
  function submit(event: FormEvent<HTMLFormElement>) {
    const v = formValues(event)
    void save.run(async () => {
      const { id } = await api.saveProperty({
        baslik: v.text('baslik'), mahalle: v.optional('mahalle'), adres: v.optional('adres'), ada_parsel: v.optional('ada_parsel'),
        fiyat: v.number('fiyat'), m2: v.number('m2'), oda_sayisi: v.optional('oda_sayisi'), ilan_linki: v.optional('ilan_linki'),
        kategori: v.text('kategori') as Property['kategori'], islem_tipi: v.text('islem_tipi') as Property['islem_tipi'],
        durum: v.text('durum') as Property['durum'], notlar: v.optional('notlar'),
        ...(profile.rol === 'broker' && advisors ? { sorumlu_id: v.optional('sorumlu_id') } : {}),
        mal_sahibi_ad: v.optional('mal_sahibi_ad'), mal_sahibi_tel: v.optional('telefon') ? requiredPhone(v.text('telefon')) : null,
      }, row?.id)
      navigate('/portfoyler/' + id, { replace: true })
    })
  }
  return <>
    <Link className="back" to={row ? '/portfoyler/' + row.id : '/portfoyler'}>← Portföyler</Link>
    <Heading title={row ? 'Portföyü düzenle' : 'Portföy ekle'} />
    <form className="panel form" onSubmit={submit}>
      <Field label="Başlık" name="baslik" defaultValue={row?.baslik} required />
      <div className="fields">
        <Select label="Kategori" name="kategori" options={categories} defaultValue={row?.kategori} />
        <Select label="İşlem" name="islem_tipi" options={propertyOperations} defaultValue={row?.islem_tipi} />
        <Select label="Durum" name="durum" options={propertyStatuses} defaultValue={row?.durum} />
        {profile.rol === 'broker' && advisors && <Select label="Sorumlu danışman" name="sorumlu_id"
          options={{ '': 'Atanmamış', ...Object.fromEntries(advisors.map(advisor => [advisor.id, advisor.ad_soyad])) }} defaultValue={row ? row.sorumlu_id ?? '' : profile.id} />}
        {profile.rol === 'broker' && advisorsError && <Notice error>{advisorsError}</Notice>}
        <Field label="Mahalle" name="mahalle" defaultValue={row?.mahalle ?? ''} />
        <Field label="Ada / parsel" name="ada_parsel" defaultValue={row?.ada_parsel ?? ''} />
        <Field label="Fiyat (TL)" name="fiyat" type="number" min="0" step="any" defaultValue={row?.fiyat ?? ''} />
        <Field label="Alan (m²)" name="m2" type="number" min="0" step="any" defaultValue={row?.m2 ?? ''} />
        <Field label="Oda sayısı" name="oda_sayisi" defaultValue={row?.oda_sayisi ?? ''} />
      </div>
      <Field label="Adres" name="adres" defaultValue={row?.adres ?? ''} />
      <Field label="İlan bağlantısı" name="ilan_linki" type="url" pattern="https?://.+" defaultValue={row?.ilan_linki ?? ''} />
      <Field label="Mal sahibi adı" name="mal_sahibi_ad" defaultValue={owner?.mal_sahibi_ad ?? ''} />
      <PhoneField label="Mal sahibi telefonu" initial={owner?.mal_sahibi_tel ?? ''} />
      <label>Notlar<textarea name="notlar" defaultValue={row?.notlar ?? ''} /></label>
      {save.error && <Notice error>{save.error}</Notice>}
      <button className="primary" disabled={save.busy}>{save.busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
    </form>
  </>
}

export function CustomerPage({ edit = false, profile }: { edit?: boolean; profile: Profile }) {
  const { id } = useParams()
  if (!id) return <CustomerForm profile={profile} />
  return <CustomerRecord key={id + edit} id={id} edit={edit} profile={profile} />
}

function CustomerRecord({ id, edit, profile }: { id: string; edit: boolean; profile: Profile }) {
  const load = useCallback(() => api.getCustomer(id), [id])
  const history = useCallback((offset: number) => api.officeShowings({ customer: id }, offset), [id])
  const { data: row, error } = useQuery(load)
  if (!row) return <Notice error={Boolean(error)}>{error ?? 'Müşteri yükleniyor…'}</Notice>
  if (edit) return <CustomerForm row={row} profile={profile} />
  return <>
    <Link className="back" to="/musteriler">← Müşteriler</Link>
    <Heading title={row.ad_soyad}><Link className="secondary" to={'/musteriler/' + id + '/duzenle'}>Düzenle</Link></Heading>
    <section className="panel">
      <div className="actions">
        <a className="secondary" href={'tel:' + phoneLinkNumber(row.telefon)}>Ara</a>
        <WhatsAppButton contact={row} advisorName={profile.ad_soyad} />
      </div>
      <Details entries={[
        ['Telefon', phoneMask(row.telefon)], ['Durum', customerStatuses[row.durum]], ['Sıcaklık', row.sicaklik && interests[row.sicaklik]],
        ['Kaynak', row.kaynak && sources[row.kaynak]], ['Aradığı', row.aradigi && categories[row.aradigi]],
        ['İşlem', row.islem_tipi && customerOperations[row.islem_tipi]], ['Bütçe (en az)', row.butce_min === null ? null : money(row.butce_min)],
        ['Bütçe (en çok)', row.butce_max === null ? null : money(row.butce_max)], ['Bölge tercihi', row.bolge_tercihi],
        ['Oda tercihi', row.oda_tercihi], ['Sonraki takip', row.sonraki_takip && displayDate(row.sonraki_takip)], ['Notlar', row.notlar],
      ]} />
    </section>
    <section><h2>Gösterim geçmişi</h2>
      <PagedList load={history} empty="Bu müşteri için henüz gösterim kaydı yok." render={showing =>
        <ShowingRow key={showing.id} showing={showing} context="customer" />} />
    </section>
    {profile.rol === 'broker' && <DeleteButton table="musteriler" id={id} path="/musteriler" />}
  </>
}

function CustomerForm({ row, profile }: { row?: Customer; profile: Profile }) {
  const navigate = useNavigate()
  const save = useSave()
  const { data: advisors, error: advisorsError } = useQuery(api.advisors)
  const broker = profile.rol === 'broker'
  function submit(event: FormEvent<HTMLFormElement>) {
    const v = formValues(event)
    void save.run(async () => {
      const { id } = await api.saveCustomer({
        ad_soyad: v.text('ad_soyad'), telefon: v.text('telefon'), kaynak: v.optional('kaynak'),
        aradigi: v.optional('aradigi') as Customer['aradigi'], islem_tipi: v.optional('islem_tipi') as Customer['islem_tipi'],
        butce_min: v.number('butce_min'), butce_max: v.number('butce_max'), bolge_tercihi: v.optional('bolge_tercihi'),
        oda_tercihi: v.optional('oda_tercihi'), sicaklik: v.optional('sicaklik') as Customer['sicaklik'],
        durum: v.text('durum') as Customer['durum'], sonraki_takip: v.optional('sonraki_takip'), notlar: v.optional('notlar'),
        ...(broker && advisors ? { danisman_id: v.text('danisman_id') } : {}),
      }, row?.id, row?.telefon)
      navigate('/musteriler/' + id, { replace: true })
    })
  }

  return <>
    <Link className="back" to={row ? '/musteriler/' + row.id : '/musteriler'}>← Müşteriler</Link>
    <Heading title={row ? 'Müşteriyi düzenle' : 'Müşteri ekle'} />
    <form className="panel form" onSubmit={submit}>
      <Field label="Ad soyad" name="ad_soyad" defaultValue={row?.ad_soyad} required />
      <PhoneField required initial={row?.telefon} />
      <div className="fields">
        {broker && advisors && <Select label="Danışman" name="danisman_id"
          options={Object.fromEntries(advisors.map(advisor => [advisor.id, advisor.ad_soyad]))} defaultValue={row?.danisman_id ?? profile.id} required />}
        {broker && advisorsError && <Notice error>{advisorsError}</Notice>}
        <Select label="Kaynak" name="kaynak" options={{ '': 'Seçin', ...sources }} defaultValue={row?.kaynak ?? ''} />
        <Select label="Aradığı" name="aradigi" options={{ '': 'Seçin', ...categories }} defaultValue={row?.aradigi ?? ''} />
        <Select label="İşlem" name="islem_tipi" options={{ '': 'Seçin', ...customerOperations }} defaultValue={row?.islem_tipi ?? ''} />
        <Select label="Sıcaklık" name="sicaklik" options={{ '': 'Seçin', ...interests }} defaultValue={row?.sicaklik ?? ''} />
        <Select label="Durum" name="durum" options={customerStatuses} defaultValue={row?.durum} />
        <Field label="Sonraki takip" name="sonraki_takip" type="date" defaultValue={row?.sonraki_takip ?? ''} />
        <Field label="Bütçe en az (TL)" name="butce_min" type="number" min="0" step="any" defaultValue={row?.butce_min ?? ''} />
        <Field label="Bütçe en çok (TL)" name="butce_max" type="number" min="0" step="any" defaultValue={row?.butce_max ?? ''} />
        <Field label="Bölge tercihi" name="bolge_tercihi" defaultValue={row?.bolge_tercihi ?? ''} />
        <Field label="Oda tercihi" name="oda_tercihi" defaultValue={row?.oda_tercihi ?? ''} />
      </div>
      <label>Notlar<textarea name="notlar" defaultValue={row?.notlar ?? ''} /></label>
      {save.error && <Notice error>{save.error}</Notice>}
      <button className="primary" disabled={save.busy}>{save.busy ? 'Kaydediliyor…' : 'Kaydet'}</button>
    </form>
  </>
}

export function DeleteButton({ table, id, path }: { table: Parameters<typeof api.deleteRecord>[0]; id: string; path: string }) {
  const [confirm, setConfirm] = useState(false)
  const save = useSave()
  const navigate = useNavigate()
  return <div className="actions">
    {confirm ? <>
      <span>{table === 'gosterimler' ? 'Gösterim kaydı kalıcı olarak silinecek.' : 'Kayıt ve bağlı gösterim ile satış kayıtları kalıcı olarak silinecek.'}</span>
      <button type="button" className="danger" disabled={save.busy} onClick={() => void save.run(async () => {
        await api.deleteRecord(table, id)
        navigate(path, { replace: true })
      })}>Silmeyi onayla</button>
      <button type="button" className="secondary" onClick={() => setConfirm(false)}>Vazgeç</button>
    </> : <button type="button" className="danger" onClick={() => setConfirm(true)}>Kaydı sil</button>}
    {save.error && <Notice error>{save.error}</Notice>}
  </div>
}
