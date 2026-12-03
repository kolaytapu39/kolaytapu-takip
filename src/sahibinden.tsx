import { useCallback, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Details, Field, Heading, Notice, PagedList, Search, Select, useQuery, useSave } from './components'
import * as api from './lib/api'
import { money } from './lib/format'
import type { Filters, SahibindenImportResult, SahibindenListing } from './types'

function choices(empty: string, values: string[] = []) {
  return Object.fromEntries([
    ['', empty],
    ...[...values].sort((a, b) => a.localeCompare(b, 'tr')).map(value => [value, value]),
  ])
}

function displayTitle(title: string) {
  return title.replace(/^kolaytapu(?:['’]dan)?(?:\s+|\s*[-–—:]\s*)/i, '').trim() || title
}

function displayPrice(listing: SahibindenListing) {
  if (listing.fiyat === null) return listing.fiyat_metin ?? 'Fiyat belirtilmemiş'
  if (!listing.para_birimi || ['TL', 'TRY'].includes(listing.para_birimi)) return money(listing.fiyat)
  return listing.fiyat_metin ?? `${listing.fiyat.toLocaleString('tr-TR')} ${listing.para_birimi}`
}

function Cover({ listing, large = false }: { listing: SahibindenListing; large?: boolean }) {
  const [failed, setFailed] = useState(false)
  return <div className={large ? 'listing-cover listing-cover-large' : 'listing-cover'}>
    {listing.kapak_yolu && !failed
      ? <img src={api.sahibindenCoverUrl(listing.kapak_yolu)} alt={large ? 'İlan kapak fotoğrafı' : ''}
          loading={large ? 'eager' : 'lazy'} onError={() => setFailed(true)} />
      : <span>Kapak fotoğrafı yok</span>}
  </div>
}

export function SahibindenListings() {
  const [filters, setFilters] = useState<Filters>({ status: 'active' })
  const { data: values, error } = useQuery(api.sahibindenFilterValues)
  const load = useCallback((offset: number) => api.sahibindenListings(filters, offset), [filters])
  function change(filter: keyof Filters, value: string) {
    setFilters(previous => ({ ...previous, [filter]: value }))
  }
  return <>
    <Heading title="Sahibinden İlanları" />
    <div className="filters">
      <Search label="İlan ara" value={filters.search ?? ''} setValue={value => change('search', value)} />
      <Select label="Danışman" options={choices('Tüm danışmanlar', values?.names)}
        value={filters.advisor ?? ''} onChange={event => change('advisor', event.target.value)} />
      <Select label="İşlem türü" options={choices('Tüm işlem türleri', values?.operations)}
        value={filters.operation ?? ''} onChange={event => change('operation', event.target.value)} />
      <Select label="Emlak türü" options={choices('Tüm emlak türleri', values?.categories)}
        value={filters.category ?? ''} onChange={event => change('category', event.target.value)} />
      <Select label="İlan durumu" options={{ active: 'Aktif', inactive: 'Pasif', all: 'Tümü' }}
        value={filters.status} onChange={event => change('status', event.target.value)} />
    </div>
    {error && <Notice error>{error}</Notice>}
    <PagedList key={JSON.stringify(filters)} load={load}
      listClassName="listing-grid" empty="Filtrelere uyan ilan bulunamadı."
      countLabel={filters.status === 'active' ? 'aktif ilan' : filters.status === 'inactive' ? 'pasif ilan' : 'ilan'}
      render={listing => <li key={listing.id}>
        <Link className="listing-card" to={listing.id}>
          <Cover listing={listing} />
          <div className="listing-card-body">
            <strong>{displayTitle(listing.baslik)}</strong>
            <p className="listing-price">{displayPrice(listing)}</p>
            <div className="listing-tags">
              {listing.islem_turu && <span>{listing.islem_turu}</span>}
              <span>{listing.danisman_adi ?? 'Danışman atanmamış'}</span>
            </div>
          </div>
        </Link>
      </li>} />
  </>
}

function AdvisorAssignment({ id, names, initial = '', onSave }: {
  id: string
  names: string[]
  initial?: string
  onSave?: (name: string) => void
}) {
  const [name, setName] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const save = useSave()
  return <form className="form" onSubmit={event => {
    event.preventDefault()
    void save.run(async () => {
      await api.assignSahibindenAdvisor(id, name || null)
      setSaved(name)
      onSave?.(name)
    })
  }}>
    <Select label="Danışman" options={choices('Danışman atanmamış', names)}
      disabled={save.busy} value={name} onChange={event => setName(event.target.value)} />
    {save.error && <Notice error>{save.error}</Notice>}
    <button className="secondary justify-self-start" disabled={save.busy || saved === name}>Danışmanı kaydet</button>
    {saved !== initial && saved === name && <Notice>Danışman güncellendi.</Notice>}
  </form>
}

function DetailAssignment({ listing }: { listing: SahibindenListing }) {
  const { data, error } = useQuery(api.sahibindenAdvisorNames)
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Danışmanlar yükleniyor…'}</Notice>
  return <AdvisorAssignment id={listing.id} names={data} initial={listing.danisman_adi ?? ''} />
}

export function SahibindenListingPage({ broker }: { broker: boolean }) {
  const { id = '' } = useParams()
  return <ListingDetail key={id} id={id} broker={broker} />
}

function ListingDetail({ id, broker }: { id: string; broker: boolean }) {
  const load = useCallback(() => api.getSahibindenListing(id), [id])
  const { data: listing, error } = useQuery(load)
  return <>
    <Link className="back" to="/ilanlar">İlanlara dön</Link>
    {listing ? <>
      <Heading title={displayTitle(listing.baslik)} />
      <article className="panel form">
        <Cover listing={listing} large />
        <p className="listing-price text-2xl">{displayPrice(listing)}</p>
        <Details entries={[
          ['Adres', listing.adres], ['Oda sayısı', listing.oda_sayisi],
          ['Brüt alan', listing.m2_brut === null ? null : `${listing.m2_brut.toLocaleString('tr-TR')} m²`],
          ['Net alan', listing.m2_net === null ? null : `${listing.m2_net.toLocaleString('tr-TR')} m²`],
          ['İşlem türü', listing.islem_turu], ['Emlak türü', [listing.emlak_turu, listing.alt_tur].filter(Boolean).join(' · ')],
          ['Durum', listing.aktif ? 'Aktif' : 'Pasif'],
          ['Danışman', broker ? null : listing.danisman_adi ?? 'Danışman atanmamış'],
        ]} />
        {(listing.ilan_no || (listing.enlem !== null && listing.boylam !== null)) && <div className="actions">
          {listing.enlem !== null && listing.boylam !== null && <a className="secondary" target="_blank" rel="noreferrer"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${listing.enlem},${listing.boylam}`)}`}>Google Haritalar</a>}
          {listing.ilan_no && <a className="secondary" target="_blank" rel="noreferrer"
            href={'https://www.sahibinden.com/ilan/' + encodeURIComponent(listing.ilan_no)}>Sahibinden'de aç</a>}
        </div>}
        {broker && <DetailAssignment listing={listing} />}
      </article>
    </> : <Notice error={Boolean(error)}>{error ?? 'İlan yükleniyor…'}</Notice>}
  </>
}

export function SahibindenImportPage() {
  const save = useSave()
  const [progress, setProgress] = useState<{ done: number; total: number }>()
  const [summary, setSummary] = useState<SahibindenImportResult>()
  const [missingCovers, setMissingCovers] = useState(0)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const file = new FormData(event.currentTarget).get('transfer')
    if (!(file instanceof File) || !file.size || save.busy) return
    setSummary(undefined)
    setProgress(undefined)
    void save.run(async () => {
      const { importSahibindenFile } = await import('./lib/sahibinden-import')
      const result = await importSahibindenFile(file, (done, total) => setProgress({ done, total }))
      setSummary(result.summary)
      setMissingCovers(result.missingCovers)
    })
  }

  return <>
    <Link className="back" to="/ayarlar">Ayarlara dön</Link>
    <Heading title="Sahibinden'den İçe Aktar" />
    <div className="panel form">
      <ol className="list-decimal space-y-2 pl-5">
        <li>Sahibinden'de Ofisim → İlanlar → İlan Transferi → Dosya oluşturarak transfer et ekranını açın.</li>
        <li>Tüm ilanları seçin ve dosyayı oluşturmak için SMS onayını tamamlayın.</li>
        <li>Hazırlanan ZIP dosyasını indirin, aşağıdan seçin ve içe aktarın.</li>
      </ol>
      <p className="muted">Yalnızca JSON dosyası seçerseniz ilan bilgileri güncellenir ve mevcut kapaklar korunur. Dosyada yer almayan ilanlar pasife alınır.</p>
      <p className="sm:hidden">Bu işlemi bilgisayardan yapmanız önerilir.</p>
      <form className="form" onSubmit={submit}>
        <Field label="Sahibinden transfer dosyası" type="file" name="transfer" accept=".zip,.json"
          disabled={save.busy} required />
        <button className="primary" disabled={save.busy}>İçe aktar</button>
      </form>
      {save.busy && (progress && progress.total > 0
        ? <label aria-live="polite">{progress.done === progress.total ? 'İlanlar kaydediliyor' : 'İlanlar işleniyor'} · {progress.done}/{progress.total}
            <progress className="w-full accent-yellow-500" value={progress.done} max={progress.total} />
          </label>
        : <Notice>{progress ? 'İlanlar kaydediliyor…' : 'Dosya okunuyor…'}</Notice>)}
      {save.error && <Notice error>{save.error}</Notice>}
      {summary && <Notice>{summary.yeni} yeni ilan · {summary.guncellenen} güncellendi · {summary.pasife_alinan} pasife alındı
        {missingCovers > 0 && <><br />{missingCovers} ilan için kapak dosyası ZIP içinde bulunamadı.</>}
      </Notice>}
    </div>
    {!!summary?.danismansiz.length && <UnassignedListings listings={summary.danismansiz} assigned={id =>
      setSummary(current => current && ({ ...current, danismansiz: current.danismansiz.filter(listing => listing.id !== id) }))
    } />}
  </>
}

function UnassignedListings({ listings, assigned }: {
  listings: SahibindenImportResult['danismansiz']
  assigned: (id: string) => void
}) {
  const { data, error } = useQuery(api.sahibindenAdvisorNames)
  return <section>
    <h2>Danışman atanmamış ilanlar ({listings.length})</h2>
    {data ? <ul className="listing-grid">{listings.map(listing => <li className="panel form" key={listing.id}>
      <Link className="font-semibold underline" to={'/ilanlar/' + listing.id}>{displayTitle(listing.baslik)}</Link>
      <AdvisorAssignment id={listing.id} names={data} onSave={() => assigned(listing.id)} />
    </li>)}</ul> : <Notice error={Boolean(error)}>{error ?? 'Danışmanlar yükleniyor…'}</Notice>}
  </section>
}
