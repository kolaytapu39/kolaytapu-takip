import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ChoiceGroup, Details, Field, formValues, Heading, Notice, PagedList, PhoneField, Search, Select, useQuery, useSave } from './components'
import * as api from './lib/api'
import { presentationOutcomes as outcomes, day, displayDate, money, phoneMask, searchable, phoneLinkNumber, whatsappNumber } from './lib/format'
import type {
  LandDealContractor, LandDealInput, LandDealKind, LandDealPlot, LandDealPresentationInput,
  LandDealPrivate, LandDealRecords, Profile,
} from './types'

const tabs = { arsalar: 'Arsalar', muteahhitler: 'Müteahhitler' }
const newLabels = { arsalar: 'Yeni arsa', muteahhitler: 'Yeni müteahhit' }
const contractorStatuses = { aktif: 'Aktif', pasif: 'Pasif' }
const plotStatuses = { aktif: 'Aktif', gorusmede: 'Görüşmede', anlasildi: 'Anlaşıldı', pasif: 'Pasif' }
const number = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 6 })
const ratio = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
type Deal = LandDealRecords[LandDealKind]

function listPath(kind: LandDealKind, office = false) {
  return '/' + kind + (kind === 'arsalar' ? office ? '' : '?kapsam=benim' : office ? '?kapsam=ofis' : '')
}

function recordPath(kind: LandDealKind, id: string) {
  return `/${kind}/${id}`
}

function plotTitle({ mahalle, ada, parsel }: Pick<LandDealPlot, 'mahalle' | 'ada' | 'parsel'>) {
  const lot = [ada && ada + ' ada', parsel && parsel + ' parsel'].filter(Boolean).join(' ')
  return lot ? mahalle + ' · ' + lot : mahalle
}

function contractorTitle(name: string, company: string | null) {
  return company ? name + ' · ' + company : name
}

const area = (value: number | null) => value === null ? null : number.format(value) + ' m²'
const percent = (value: number | null) => value === null ? null : '%' + number.format(value)
const zoning = (plot: LandDealPlot) => [
  plot.imar_durumu,
  plot.kat_adedi !== null && plot.kat_adedi + ' kat',
  plot.emsal !== null && 'Emsal ' + ratio.format(plot.emsal),
].filter(Boolean).join(' · ')

function areaRange({ min_m2: min, max_m2: max }: LandDealContractor) {
  if (min !== null && max !== null) return number.format(min) + '–' + area(max)
  if (min !== null) return 'En az ' + area(min)
  if (max !== null) return 'En fazla ' + area(max)
  return null
}

function DealCard({ row, office }: { row: Deal; office: boolean }) {
  const status = plotStatuses[row.durum]
  const kind = 'mahalle' in row ? 'arsalar' : 'muteahhitler'
  return <li><Link className="record record-link" to={recordPath(kind, row.id)} state={{ office }}>
    {'mahalle' in row ? <>
      <span className="plot-card-heading"><strong>{row.mahalle}</strong>
        <span className="plot-kind" data-kind={row.islem_turu}>{plotKinds[row.islem_turu]}</span>
      </span>
      <span>{[row.ada && 'ada ' + row.ada, row.parsel && 'parsel ' + row.parsel, area(row.arsa_m2)].filter(Boolean).join(' · ')}</span>
      <span className="plot-demand">{plotDemand(row)}</span>
      <small className="muted">{[zoning(row), row.sahip_ad, row.danisman_adi].filter(Boolean).join(' · ')}</small>
    </> : <>
      <strong>{contractorTitle(row.ad_soyad, row.firma)}</strong>
      {row.aranan_bolgeler && <span>{row.aranan_bolgeler}</span>}
      {areaRange(row) && <span>{areaRange(row)}</span>}
      {row.max_sahibe_oran !== null && <span>Sahibe en fazla {percent(row.max_sahibe_oran)}</span>}
    </>}
    {!('mahalle' in row) && <span className="chips"><span className="customer-badge">{status}</span>
      <span className="customer-badge">Danışman: {row.danisman_adi}</span>
    </span>}
    {row.kaynak && <span className="muted">Kaynak: {row.kaynak}</span>}
  </Link></li>
}

function DealList({ rows, office, empty }: { rows: Deal[]; office: boolean; empty: string }) {
  const load = useCallback(async (offset: number) => ({
    items: rows.slice(offset, offset + api.pageSize),
    next: offset + api.pageSize < rows.length ? offset + api.pageSize : null,
  }), [rows])
  return <PagedList load={load} empty={empty} render={row => <DealCard key={row.id} row={row} office={office} />} />
}

const plotKinds = { kat_karsiligi: 'Kat karşılığı', satilik: 'Satılık' }
const plotDemand = (plot: Pick<LandDealPlot, 'islem_turu' | 'fiyat' | 'talep_metni'>) => plot.islem_turu === 'satilik'
  ? plot.fiyat === null ? null : money(plot.fiyat)
  : plot.talep_metni

export function LandDeals({ profile, kind }: { profile: Profile; kind: LandDealKind }) {
  const [params, setParams] = useSearchParams()
  const office = kind === 'arsalar' ? params.get('kapsam') !== 'benim' : params.get('kapsam') === 'ofis'
  return <>
    <Heading title={tabs[kind]}><Link className="primary" to={recordPath(kind, 'yeni')} state={{ office }}>
      {kind === 'arsalar' ? '+ Arsa ekle' : '+ Müteahhit ekle'}</Link></Heading>
    {kind === 'muteahhitler' && <nav className="customer-tabs" aria-label="Müteahhit kapsamı">
      <Link to={listPath(kind)} aria-current={!office ? 'page' : undefined}>Benimkiler</Link>
      <Link to={listPath(kind, true)} aria-current={office ? 'page' : undefined}>Ofis</Link>
    </nav>}
    <FilteredDeals kind={kind} office={office} profile={profile}
      changeScope={next => setParams(next ? {} : { kapsam: 'benim' })} />
  </>
}

function FilteredDeals({ kind, office, profile, changeScope }: {
  kind: LandDealKind; office: boolean; profile: Profile; changeScope: (office: boolean) => void
}) {
  const load = useCallback(() => api.landDealRecords(kind, office ? undefined : profile), [kind, office, profile])
  const { data, error } = useQuery(load)
  const [search, setSearch] = useState('')
  const [operation, setOperation] = useState('all')
  const [status, setStatus] = useState('')
  const [advisor, setAdvisor] = useState('')
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Kayıtlar yükleniyor…'}</Notice>

  const advisors = new Map(data.map(row => [row.danisman_id, row.danisman_adi]))
  const needle = searchable(search)
  const rows = data.filter(row => (!status || row.durum === status) && (!advisor || row.danisman_id === advisor)
    && (operation === 'all' || ('mahalle' in row && row.islem_turu === operation))
    && searchable('mahalle' in row ? [row.mahalle, row.ada, row.parsel, row.ada && row.parsel && row.ada + '/' + row.parsel, row.sahip_ad].join(' ') : row.aranan_bolgeler ?? '').includes(needle))
  return <>
    {kind === 'arsalar' && <ChoiceGroup legend="Arsa işlem türü" items={{ all: 'Tümü', ...plotKinds }} segment
      selected={operation} choose={setOperation} />}
    <div className="panel filters">
      <Search label={kind === 'arsalar' ? 'Mahalle, ada/parsel veya sahip ara' : 'Bölge ara'} value={search} setValue={setSearch} />
      <Select label="Durum" options={{ '': 'Tümü', ...(kind === 'arsalar' ? plotStatuses : contractorStatuses) }}
        value={status} onChange={event => setStatus(event.target.value)} />
      {kind === 'arsalar' && <label>Kapsam<select value={office ? 'ofis' : 'benim'}
        onChange={event => changeScope(event.target.value === 'ofis')}>
        <option value="ofis">Ofis</option><option value="benim">Benim</option>
      </select></label>}
      <Select label="Danışman" options={{ '': 'Tümü', ...Object.fromEntries([...advisors].sort((a, b) => a[1].localeCompare(b[1], 'tr'))) }}
        value={advisor} onChange={event => setAdvisor(event.target.value)} />
    </div>
    <DealList key={JSON.stringify([search, status, advisor, operation])} rows={rows} office={office} empty="Kayıt bulunamadı." />
  </>
}

function matchScore(plot: LandDealPlot, contractor: LandDealContractor) {
  const regions = (contractor.aranan_bolgeler ?? '').split(',').map(searchable).filter(Boolean)
  const min = contractor.min_m2
  const max = contractor.max_m2
  const size = plot.arsa_m2
  if (plot.islem_turu !== 'kat_karsiligi') return -1
  const limit = contractor.max_sahibe_oran
  const demand = plot.talep_metni?.match(/^\s*%(\d+(?:[.,]\d+)?)(?![\d.,])(?:\s|$)/)?.[1]
  const share = demand ? Number(demand.replace(',', '.')) : null
  if (regions.length && !regions.includes(searchable(plot.mahalle))) return -1
  if (min !== null && (size === null || size < min)) return -1
  if (max !== null && (size === null || size > max)) return -1
  if (limit !== null && share !== null && share > limit) return -1
  return Number(regions.length > 0) + Number(min !== null || max !== null)
    + Number(limit !== null && share !== null)
}

export function LandDealPage({ kind, profile, edit = false }: { kind: LandDealKind; profile: Profile; edit?: boolean }) {
  const { id } = useParams()
  if (!id) return <DealForm kind={kind} profile={profile} />
  return <DealDetail key={kind + id + edit} id={id} kind={kind} profile={profile} edit={edit} />
}

function DealDetail({ id, kind, profile, edit }: { id: string; kind: LandDealKind; profile: Profile; edit: boolean }) {
  const load = useCallback(() => api.landDealRecord(kind, id, profile), [kind, id, profile])
  const { data, error } = useQuery(load)
  const { state } = useLocation()
  if (!data) return <><Link className="back" to={listPath(kind, true)}>← {tabs[kind]}</Link>
    <Notice error={Boolean(error)}>{error ?? 'Kayıt yükleniyor…'}</Notice></>
  const { row, contact } = data
  if (edit && contact) return <DealForm kind={kind} profile={profile} row={row} contact={contact} />

  const title = 'mahalle' in row ? plotTitle(row) : contractorTitle(row.ad_soyad, row.firma)
  const entries: [string, ReactNode][] = 'mahalle' in row ? [
    ['Arsa sahibi', row.sahip_ad], ['Arsa alanı', area(row.arsa_m2)], ['İmar', zoning(row)],
    ['TAKS', row.taks === null ? null : ratio.format(row.taks)], ['Taban oturumu', area(row.taban_oturumu_m2)],
    ['Normal kat', area(row.normal_kat_m2)], ['Toplam inşaat', area(row.toplam_insaat_m2)], ['İşlem türü', plotKinds[row.islem_turu]],
    [row.islem_turu === 'satilik' ? 'Satış fiyatı' : 'İstenen oran ve talepler', plotDemand(row)],
  ] : [
    ['Aranan bölgeler', row.aranan_bolgeler], ['Arsa alanı', areaRange(row)], ['Sahibe en fazla', percent(row.max_sahibe_oran)],
    ['Tercih edilen kat adedi', row.tercih_kat_adedi],
  ]
  return <>
    <Link className="back" to={listPath(kind, state?.office ?? (kind === 'arsalar' || !row.benim))}>← {tabs[kind]}</Link>
    <Heading title={title}>{contact && <Link className="secondary" to={recordPath(kind, id) + '/duzenle'} state={state}>Düzenle</Link>}</Heading>
    <div className="panel">
      <Details entries={[...entries, ['Danışman', row.danisman_adi], ['Durum', plotStatuses[row.durum]], ['Kaynak', row.kaynak],
        ['Talepler', 'mahalle' in row ? null : row.talepler], ['Telefon', contact?.telefon && phoneMask(contact.telefon)], ['Notlar', contact?.notlar]]} />
      {contact?.telefon && <div className="actions">
        <a className="secondary" href={'tel:' + phoneLinkNumber(contact.telefon)}>Ara</a>
        <a className="secondary" href={'https://wa.me/' + whatsappNumber(contact.telefon)} target="_blank" rel="noreferrer">WhatsApp</a>
      </div>}
      {!contact && <p className="muted mt-3">İletişim bilgisi yalnızca kaydın danışmanına görünür</p>}
    </div>
    {'mahalle' in row ? <DealConnections row={row} kind="arsalar" /> : <DealConnections row={row} kind="muteahhitler" />}
  </>
}

function DealConnections({ row, kind }: { row: Deal; kind: LandDealKind }) {
  const other = kind === 'arsalar' ? 'muteahhitler' : 'arsalar'
  const load = useCallback(() => api.landDealRecords(other), [other])
  const { data, error } = useQuery(load)
  const [revision, setRevision] = useState(0)
  const arsa = 'mahalle' in row ? row.id : undefined
  const muteahhit = 'mahalle' in row ? undefined : row.id
  const history = useCallback((offset: number) => api.landDealPresentations(offset, arsa, muteahhit), [arsa, muteahhit])

  const matches = useMemo(() => data?.filter(candidate => candidate.durum === 'aktif')
    .map(candidate => ({
      candidate,
      score: 'mahalle' in row && !('mahalle' in candidate) ? matchScore(row, candidate)
        : !('mahalle' in row) && 'mahalle' in candidate && row.durum === 'aktif' ? matchScore(candidate, row) : -1,
    }))
    .filter(match => match.score >= 0).sort((a, b) => b.score - a.score).map(match => match.candidate), [data, row])
  return <>
    <section>
      <h2>{arsa ? 'Uygun müteahhitler' : 'Uygun arsalar'}</h2>
      {matches ? <DealList rows={matches} office empty="Eşleşen kayıt bulunamadı." />
        : <Notice error={Boolean(error)}>{error ?? 'Eşleşmeler yükleniyor…'}</Notice>}
    </section>
    <section>
      <h2>Sunumlar</h2>
      <PagedList key={revision} load={history} empty="Henüz sunum kaydı yok." render={item => <li key={item.id} className="record history">
        <time dateTime={item.tarih}>{displayDate(item.tarih)}</time>
        <div>
          <Link className="text-button" to={recordPath(other, arsa ? item.muteahhit_id : item.arsa_id)}>
            {arsa ? contractorTitle(item.muteahhit_adi, item.firma) : plotTitle(item)}
          </Link>
          <p className="plot-demand">{plotKinds[item.islem_turu]}{plotDemand(item) && ' · ' + plotDemand(item)}</p>
          <p>{outcomes[item.sonuc]}{item.teklif_oran !== null && ' · Teklif ' + percent(item.teklif_oran)}</p>
          <p className="muted">Danışman: {item.danisman_adi}</p>
          {item.notlar && <p>{item.notlar}</p>}
        </div>
      </li>} />
      <h2>Sunum ekle</h2>
      {data ? <PresentationForm key={revision} row={row} candidates={data} saved={() => setRevision(value => value + 1)} />
        : <Notice error={Boolean(error)}>{error ?? 'Sunum seçenekleri yükleniyor…'}</Notice>}
      {revision > 0 && <Notice>Sunum kaydedildi.</Notice>}
    </section>
  </>
}

function PresentationForm({ row, candidates, saved }: { row: Deal; candidates: Deal[]; saved: () => void }) {
  const [selected, setSelected] = useState('')
  const [duplicate, setDuplicate] = useState('')
  const save = useSave()
  const isPlot = 'mahalle' in row
  const arsa = isPlot ? row.id : selected
  const muteahhit = isPlot ? selected : row.id
  const load = useCallback(async () => ({
    arsa, muteahhit,
    exists: Boolean(arsa && muteahhit && await api.hasLandDealPresentation(arsa, muteahhit)),
  }), [arsa, muteahhit])
  const { data, error } = useQuery(load)
  const checked = data?.arsa === arsa && data.muteahhit === muteahhit
  const warned = (checked && data.exists) || (selected !== '' && duplicate === selected)
  if (!candidates.length) return <Notice>{isPlot ? 'Sunum için önce bir müteahhit ekleyin.' : 'Sunum için önce bir arsa ekleyin.'}</Notice>

  const options = Object.fromEntries(candidates.map(candidate => [
    candidate.id, 'mahalle' in candidate ? [plotTitle(candidate), plotKinds[candidate.islem_turu], plotDemand(candidate), candidate.sahip_ad].filter(Boolean).join(' · ') : contractorTitle(candidate.ad_soyad, candidate.firma),
  ]))

  function choose(value: string) {
    setDuplicate('')
    setSelected(value)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    if (!arsa || !muteahhit || !checked || save.busy) return
    void save.run(async () => {
      if (!warned && await api.hasLandDealPresentation(arsa, muteahhit)) {
        setDuplicate(selected)
        return
      }
      await api.saveLandDealPresentation({
        arsa_id: arsa, muteahhit_id: muteahhit, tarih: values.text('tarih'),
        sonuc: values.text('sonuc') as LandDealPresentationInput['sonuc'],
        teklif_oran: values.number('teklif_oran'), notlar: values.optional('notlar'),
      })
      saved()
    })
  }

  const plot = isPlot ? row : candidates.find(candidate => candidate.id === arsa)
  return <form className="panel form" onSubmit={submit}>
    {plot && 'mahalle' in plot && <p>{plotKinds[plot.islem_turu]}{plotDemand(plot) && ' · ' + plotDemand(plot)}</p>}
    <Select label="Arsa" options={isPlot ? { [row.id]: plotTitle(row) } : { '': 'Arsa seçin', ...options }}
      value={arsa} disabled={isPlot || save.busy} onChange={event => choose(event.target.value)} required />
    <Select label="Müteahhit" options={isPlot ? { '': 'Müteahhit seçin', ...options } : { [row.id]: contractorTitle(row.ad_soyad, row.firma) }}
      value={muteahhit} disabled={!isPlot || save.busy} onChange={event => choose(event.target.value)} required />
    <div className="fields">
      <Field label="Tarih" name="tarih" type="date" defaultValue={day()} required />
      <Select label="Sonuç" name="sonuc" options={outcomes} required />
      <NumericField label="Teklif oranı (%)" name="teklif_oran" max={100} />
    </div>
    <label>Not<textarea name="notlar" /></label>
    {arsa && muteahhit && !checked && <Notice error={Boolean(error)}>{error ?? 'Önceki sunumlar kontrol ediliyor…'}</Notice>}
    {warned && <Notice>Bu arsa daha önce bu müteahhide sunuldu. Sunumlar listesinden önceki kayıtları inceleyebilirsiniz.</Notice>}
    {save.error && <Notice error>{save.error}</Notice>}
    <button className="primary" disabled={!arsa || !muteahhit || !checked || save.busy}>
      {save.busy ? 'Kaydediliyor…' : warned ? 'Yine de kaydet' : 'Sunumu kaydet'}
    </button>
  </form>
}

function NumericField({ label, name, value, max, integer }: {
  label: string; name: string; value?: number | null; max?: number; integer?: boolean
}) {
  return <Field label={label} name={name} type="number" min={0} max={max} step={integer ? 1 : 'any'} defaultValue={value ?? ''} />
}

function DealForm({ kind, profile, row, contact }: {
  kind: LandDealKind; profile: Profile; row?: Deal; contact?: LandDealPrivate
}) {
  const navigate = useNavigate()
  const { state } = useLocation()
  const save = useSave()
  const isPlot = kind === 'arsalar'
  const plot = row && 'mahalle' in row ? row : undefined
  const [operation, setOperation] = useState<LandDealPlot['islem_turu']>(plot?.islem_turu ?? 'kat_karsiligi')
  const [demand, setDemand] = useState(plot?.talep_metni ?? '')
  const [price, setPrice] = useState(plot?.fiyat == null ? '' : number.format(plot.fiyat))
  const contractor = row && !('mahalle' in row) ? row : undefined
  const broker = profile.rol === 'broker'
  const load = useCallback(() => broker ? api.advisors() : Promise.resolve([]), [broker])
  const { data: advisors, error } = useQuery(load)
  const advisorOptions = Object.fromEntries(advisors?.map(advisor => [advisor.id, advisor.ad_soyad]) ?? [])
  advisorOptions[profile.id] = profile.ad_soyad
  if (row) advisorOptions[row.danisman_id] = row.danisman_adi

  function submit(event: FormEvent<HTMLFormElement>) {
    const v = formValues(event)
    void save.run(async () => {
      const common = {
        kaynak: v.optional('kaynak'), talepler: isPlot ? row?.talepler ?? null : v.optional('talepler'), notlar: v.optional('notlar'),
        danisman_id: broker ? v.text('danisman_id') : profile.id,
      }
      const phone = v.optional('telefon')
      if (isPlot) {
        const salePrice = operation === 'satilik' && price !== '' ? Number(price.replaceAll('.', '').replace(',', '.')) : null
        if (operation === 'satilik' && (salePrice === null || !Number.isFinite(salePrice) || salePrice < 0)) {
          throw new Error('Geçerli bir satış fiyatı girin.')
        }
        const input: LandDealInput<'arsalar'> = {
          ...common, mahalle: v.text('mahalle'), ada: v.optional('ada'), parsel: v.optional('parsel'),
          arsa_m2: v.number('arsa_m2'), imar_durumu: v.optional('imar_durumu'), kat_adedi: v.number('kat_adedi'),
          emsal: v.number('emsal'), taks: v.number('taks'), taban_oturumu_m2: v.number('taban_oturumu_m2'),
          normal_kat_m2: v.number('normal_kat_m2'), toplam_insaat_m2: v.number('toplam_insaat_m2'),
          islem_turu: operation, fiyat: salePrice, talep_metni: operation === 'kat_karsiligi' ? demand.trim() || null : null,
          sahip_ad: v.text('sahip_ad'), durum: v.text('durum') as LandDealPlot['durum'],
        }
        if (!input.mahalle || !input.sahip_ad) throw new Error('Mahalle ve arsa sahibi adı zorunludur.')
        const { id } = await api.saveLandDeal('arsalar', input, phone, row?.id)
        navigate(recordPath('arsalar', id), { replace: true, state })
      } else {
        const input: LandDealInput<'muteahhitler'> = {
          ...common, ad_soyad: v.text('ad_soyad'), firma: v.optional('firma'), aranan_bolgeler: v.optional('aranan_bolgeler'),
          min_m2: v.number('min_m2'), max_m2: v.number('max_m2'), max_sahibe_oran: v.number('max_sahibe_oran'),
          tercih_kat_adedi: v.optional('tercih_kat_adedi'), durum: v.text('durum') as LandDealContractor['durum'],
        }
        if (!input.ad_soyad) throw new Error('Müteahhit adı zorunludur.')
        if (input.min_m2 !== null && input.max_m2 !== null && input.min_m2 > input.max_m2) {
          throw new Error('En az alan, en fazla alandan büyük olamaz.')
        }
        const { id } = await api.saveLandDeal('muteahhitler', input, phone, row?.id)
        navigate(recordPath('muteahhitler', id), { replace: true, state })
      }
    })
  }

  return <>
    <Link className="back" to={row ? recordPath(kind, row.id) : listPath(kind, state?.office)} state={state}>← {row ? 'Kayda dön' : tabs[kind]}</Link>
    <Heading title={row ? (isPlot ? 'Arsayı düzenle' : 'Müteahhidi düzenle') : newLabels[kind]} />
    <form className="panel form" onSubmit={submit}>
      {isPlot ? <>
        <ChoiceGroup legend="Arsa sahibi ne istiyor?" items={plotKinds} selected={operation}
          choose={value => setOperation(value as LandDealPlot['islem_turu'])} segment />
        {operation === 'kat_karsiligi' ? <label>İstenen oran ve talepler
          <textarea value={demand} onChange={event => setDemand(event.target.value)} maxLength={500}
            placeholder="Örn. %30–35 arası, toplam 15 daire istiyor" aria-describedby="plot-demand-help" />
          <small id="plot-demand-help" className="muted">Serbest yazı: oran, daire sayısı, dükkân ya da peşinat talebi…</small>
        </label> : <Field label="Satış fiyatı (TL)" inputMode="decimal" required value={price}
          onChange={event => {
            const raw = event.target.value.replaceAll('.', '')
            if (!/^\d*(,\d{0,2})?$/.test(raw)) return
            const [lira, kurus] = raw.split(',')
            setPrice(lira.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (kurus === undefined ? '' : ',' + kurus))
          }} />}
        <div className="fields fields-three">
          <Field label="Mahalle" name="mahalle" defaultValue={plot?.mahalle} required />
          <Field label="Ada" name="ada" defaultValue={plot?.ada ?? ''} />
          <Field label="Parsel" name="parsel" placeholder="4,5,6" defaultValue={plot?.parsel ?? ''} />
        </div>
        <div className="fields">
          <NumericField label="Arsa m²" name="arsa_m2" value={plot?.arsa_m2} />
          <Field label="İmar durumu" name="imar_durumu" defaultValue={plot?.imar_durumu ?? ''} />
          <Field label="Arsa sahibi" name="sahip_ad" defaultValue={plot?.sahip_ad} required />
          <PhoneField label="Arsa sahibi telefonu" initial={contact?.telefon ?? ''} />
        </div>
        <details className="form">
          <summary>+ Ayrıntılar</summary>
          <div className="fields">
            <NumericField label="Kat adedi" name="kat_adedi" value={plot?.kat_adedi} integer />
            <NumericField label="Emsal (KAKS)" name="emsal" value={plot?.emsal} />
            <NumericField label="TAKS" name="taks" value={plot?.taks} />
            <NumericField label="Taban oturumu (m²)" name="taban_oturumu_m2" value={plot?.taban_oturumu_m2} />
            <NumericField label="Normal kat (m²)" name="normal_kat_m2" value={plot?.normal_kat_m2} />
            <NumericField label="Toplam inşaat (m²)" name="toplam_insaat_m2" value={plot?.toplam_insaat_m2} />
            <Select label="Durum" name="durum" options={plotStatuses} defaultValue={row?.durum ?? 'aktif'} />
            <Field label="Kaynak" name="kaynak" defaultValue={row?.kaynak ?? ''} />
          </div>
          <label>Notlar<textarea name="notlar" defaultValue={contact?.notlar ?? ''} /></label>
        </details>
      </> : <>
        <div className="fields">
          <Field label="Ad soyad" name="ad_soyad" defaultValue={contractor?.ad_soyad} required />
          <Field label="Firma" name="firma" defaultValue={contractor?.firma ?? ''} />
          <Field label="Aranan bölgeler (virgülle ayırın)" name="aranan_bolgeler" defaultValue={contractor?.aranan_bolgeler ?? ''} />
          <NumericField label="En az alan (m²)" name="min_m2" value={contractor?.min_m2} />
          <NumericField label="En fazla alan (m²)" name="max_m2" value={contractor?.max_m2} />
          <NumericField label="Sahibe en fazla (%)" name="max_sahibe_oran" value={contractor?.max_sahibe_oran} max={100} />
          <Field label="Tercih edilen kat adedi" name="tercih_kat_adedi" defaultValue={contractor?.tercih_kat_adedi ?? ''} />
          <PhoneField initial={contact?.telefon ?? ''} />
          <Select label="Durum" name="durum" options={contractorStatuses} defaultValue={row?.durum ?? 'aktif'} />
          <Field label="Kaynak" name="kaynak" defaultValue={row?.kaynak ?? ''} />
        </div>
        <label>Talepler<textarea name="talepler" defaultValue={row?.talepler ?? ''} /></label>
        <label>Notlar<textarea name="notlar" defaultValue={contact?.notlar ?? ''} /></label>
      </>}
      {broker && <Select label="Danışman" name="danisman_id" options={advisorOptions}
        defaultValue={row?.danisman_id ?? profile.id} required />}
      {error && <Notice error>{error}</Notice>}
      {save.error && <Notice error>{save.error}</Notice>}
      <div className={isPlot ? 'save-bar' : undefined}>
        <button className="primary" disabled={save.busy}>{save.busy ? 'Kaydediliyor…' : isPlot ? 'Arsayı kaydet' : 'Kaydet'}</button>
      </div>
    </form>
  </>
}
