import { useCallback, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import * as api from './lib/api'
import { ChoiceGroup, Details, Field, formValues, Heading, Notice, PagedList, PhoneField, Search, Select, useQuery, useSave } from './components'
import { PropertyCardContent, PropertyCover, propertyAdvisor } from './property-card'
import { displayDate, editableSaleStatuses, listingTitle, money, monthRange, phoneMask, saleFinancialLabels, saleOperations, saleStatuses } from './lib/format'
import type { Profile, PropertyWithListing, Sale, SaleApprovalValues, SaleFinancialField, SaleStatus } from './types'

function SaleBadge({ status }: { status: SaleStatus }) {
  return <span className="sale-badge" data-status={status}>{saleStatuses[status]}</span>
}

export function Sales({ profile }: { profile: Profile }) {
  const [status, setStatus] = useState('')
  const [advisor, setAdvisor] = useState('')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const broker = profile.rol === 'broker'
  const { data: advisors, error } = useQuery(api.advisors)
  const names = Object.fromEntries((advisors ?? []).map(row => [row.id, row.ad_soyad]))
  const load = useCallback((offset: number) => api.sales({ status, advisor, start, end }, offset), [status, advisor, start, end])
  return <>
    <Heading title="Satışlar"><Link className="primary" to="/satislar/yeni">+ Yeni satış</Link></Heading>
    <SalesMonth profile={profile} />
    <div className="filters">
      <Select label="Durum" options={{ '': 'Tümü', ...saleStatuses }} value={status} onChange={e => setStatus(e.target.value)} />
      {broker && <Select label="Danışman" options={{ '': 'Tümü', ...names }} value={advisor} onChange={e => setAdvisor(e.target.value)} />}
      <Field label="Kayıt başlangıcı" type="date" value={start} onChange={e => setStart(e.target.value)} />
      <Field label="Kayıt bitişi" type="date" value={end} min={start || undefined} onChange={e => setEnd(e.target.value)} />
    </div>
    {error && <Notice error>{error}</Notice>}
    {start && end && end < start ? <Notice error>Bitiş tarihi başlangıçtan önce olamaz.</Notice> :
      <PagedList key={JSON.stringify([status, advisor, start, end])} load={load} empty="Satış bulunamadı." render={sale =>
        <li key={sale.id}><Link className="record record-link sale-row" to={'/satislar/' + sale.id}>
          <span className="sale-property"><PropertyCover path={sale.portfoy?.sahibinden_ilanlar?.kapak_yolu} />
            <span><strong>{listingTitle(sale.portfoy?.baslik ?? 'Portföy')}</strong>
              <span className="muted block">{sale.musteri?.ad_soyad ?? 'Müşteri'} · {names[sale.danisman_id] ?? (broker ? 'Danışman' : profile.ad_soyad)}</span>
              <span className="block">{money(sale.tutar)} · Komisyon {money(sale.toplam_komisyon)}</span></span>
          </span>
          <SaleBadge status={sale.durum} />
        </Link></li>
      } />}
  </>
}

function SalesMonth({ profile }: { profile: Profile }) {
  const broker = profile.rol === 'broker'
  const load = useCallback(() => api.completedSales(monthRange(), broker ? undefined : profile.id), [broker, profile.id])
  const { data, error } = useQuery(load)
  const sum = (key: 'tutar' | 'toplam_komisyon' | 'ofis_payi' | 'danisman_hakedis') => money(data?.reduce((total, row) => total + row[key], 0) ?? 0)
  return <section className="panel"><h2>Bu ay tamamlanan işlemler</h2>
    {data ? <Details entries={[
      ['Satış adedi', data.length], ['Ciro', sum('tutar')], ['Toplam komisyon', sum('toplam_komisyon')],
      broker ? ['Ofis payı', sum('ofis_payi')] : ['Hakedişim', sum('danisman_hakedis')],
    ]} /> : <Notice error={Boolean(error)}>{error ?? 'Satış özeti yükleniyor…'}</Notice>}
  </section>
}

export function SalePage({ profile, edit, approve }: { profile: Profile; edit?: boolean; approve?: boolean }) {
  const { id } = useParams()
  return id ? <ExistingSale key={JSON.stringify([id, edit, approve])} id={id} profile={profile} edit={edit} approve={approve} /> : <SaleForm profile={profile} />
}

function ExistingSale({ id, profile, edit, approve }: { id: string; profile: Profile; edit?: boolean; approve?: boolean }) {
  const load = useCallback(() => api.getSale(id), [id])
  const { data: sale, error } = useQuery(load)
  const { data: advisors, error: advisorError } = useQuery(api.advisors)
  if (!sale) return <Notice error={Boolean(error)}>{error ?? 'Satış yükleniyor…'}</Notice>
  const broker = profile.rol === 'broker'
  const completed = sale.durum === 'tamamlandi'
  const pending = sale.durum === 'kapora' || sale.durum === 'tapu_bekleniyor'
  const canEdit = !completed && (broker || sale.musteri !== null)
  if (broker && ((edit && completed) || (approve && pending))) return <SaleReview sale={sale} correction={completed} />
  if (edit && canEdit) return <SaleForm profile={profile} sale={sale} />
  return <>
    <Heading title="Satış detayı">
      {(canEdit || (broker && completed)) && <Link className="secondary" to={'/satislar/' + id + '/duzenle'}>{completed ? 'Düzelt' : 'Düzenle'}</Link>}
    </Heading>
    <section className="panel">
      {sale.portfoy && <Link to={'/portfoyler/' + sale.portfoy_id}>
        <PropertyCardContent row={sale.portfoy} advisor={propertyAdvisor(sale.portfoy, advisors)} />
      </Link>}
      {advisorError && <Notice error>{advisorError}</Notice>}
      <Details entries={[
        ['Durum', <SaleBadge status={sale.durum} />], ['İşlem', saleOperations[sale.islem_tipi]],
        ['Alıcı / kiracı', sale.musteri?.ad_soyad], ['Danışman', advisors?.find(row => row.id === sale.danisman_id)?.ad_soyad],
        ['Tutar', money(sale.tutar)], ['Alıcı komisyonu', money(sale.alici_komisyon)], ['Satıcı komisyonu', money(sale.satici_komisyon)],
        ['Danışman payı', '%' + sale.danisman_payi_yuzde], ['Toplam komisyon', money(sale.toplam_komisyon)],
        ['Danışman hakedişi', money(sale.danisman_hakedis)], ['Ofis payı', money(sale.ofis_payi)],
        ['Kapora tarihi', sale.kapora_tarihi && displayDate(sale.kapora_tarihi)], ['Tapu tarihi', sale.tapu_tarihi && displayDate(sale.tapu_tarihi)],
        ['Tamamlanma tarihi', sale.tamamlanma_tarihi && displayDate(sale.tamamlanma_tarihi)], ['Not', sale.notlar],
      ]} />
    </section>
    {completed && <SaleCorrectionHistory id={id} />}
    {broker && pending && <Link className="primary" to={'/onay-bekleyenler/' + id}>Onayı incele</Link>}
    <Link className="secondary" to="/satislar">Satışlara dön</Link>
  </>
}

function SaleForm({ profile, sale }: { profile: Profile; sale?: Sale }) {
  const save = useSave()
  const navigate = useNavigate()
  const [property, setProperty] = useState<PropertyWithListing | null>(sale?.portfoy ?? null)
  const [customer, setCustomer] = useState(sale?.musteri ?? null)
  const [customerMode, setCustomerMode] = useState('existing')
  const [propertySearch, setPropertySearch] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [amount, setAmount] = useState(String(sale?.tutar ?? ''))
  const [buyer, setBuyer] = useState(String(sale?.alici_komisyon ?? 0))
  const [seller, setSeller] = useState(String(sale?.satici_komisyon ?? 0))
  const [share, setShare] = useState(String(sale?.danisman_payi_yuzde ?? profile.varsayilan_danisman_payi_yuzde ?? 0))
  const { data: advisors, error: advisorError } = useQuery(api.advisors)
  const broker = profile.rol === 'broker'
  const operation = property?.islem_tipi === 'kiralik' ? 'kiralama' : 'satis'
  const total = Number(buyer) + Number(seller)
  const loadProperties = useCallback((offset: number) => api.properties({ search: propertySearch }, offset), [propertySearch])
  const loadCustomers = useCallback((offset: number) => api.customers({ search: customerSearch }, offset), [customerSearch])

  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    void save.run(async () => {
      if (!property) throw new Error('Bir portföy seçin.')
      const advisor = values.text('danisman_id') || profile.id
      let selected = customer
      if (customerMode === 'new') {
        const name = values.text('ad_soyad')
        if (!name) throw new Error('Müşterinin adını girin.')
        const { id } = await api.saveCustomer({
          ad_soyad: name, telefon: values.text('telefon'), danisman_id: advisor,
          islem_tipi: operation === 'kiralama' ? 'kiralama' : 'satin_alma', aradigi: property.kategori,
        })
        selected = { id, ad_soyad: name }
        setCustomer(selected)
        setCustomerMode('existing')
      }
      if (!selected) throw new Error('Bir müşteri seçin.')
      const { id } = await api.saveSale({
        portfoy_id: property.id, musteri_id: selected.id, danisman_id: advisor,
        islem_tipi: operation, tutar: Number(amount), alici_komisyon: Number(buyer), satici_komisyon: Number(seller),
        ...(broker && { danisman_payi_yuzde: Number(share) }), kapora_tarihi: values.optional('kapora_tarihi'), tapu_tarihi: values.optional('tapu_tarihi'),
        durum: values.text('durum') as SaleStatus, notlar: values.optional('notlar'),
      }, sale?.id)
      navigate('/satislar/' + id, { replace: true })
    })
  }

  return <>
    <Heading title={sale ? 'Satışı düzenle' : 'Yeni satış'} />
    <form className="form" onSubmit={submit}>
      <fieldset className="form" disabled={save.busy}>
        <section className="panel form"><h2>Portföy</h2>
          {property ? <>
            <PropertyCardContent row={property} advisor={propertyAdvisor(property, advisors)} />
            <button type="button" className="secondary justify-self-start" onClick={() => setProperty(null)}>Portföyü değiştir</button>
          </> : <>
            <Search label="Portföy no, başlık veya mahalle ara" value={propertySearch} setValue={setPropertySearch} />
            <PagedList key={propertySearch} interactive load={loadProperties} empty="Portföy bulunamadı." render={row =>
              <li key={row.id}><button type="button" onClick={() => setProperty(row)}><PropertyCardContent row={row} advisor={propertyAdvisor(row, advisors)} /></button></li>
            } />
          </>}
          {property && <p>İşlem tipi · <strong>{saleOperations[operation]}</strong></p>}
        </section>
        <section className="panel form">
          <ChoiceGroup legend={operation === 'kiralama' ? 'Kiracı' : 'Alıcı'} items={{ existing: 'Kayıtlı müşteri', new: 'Yeni müşteri' }}
            selected={customerMode} choose={setCustomerMode} />
          {customerMode === 'new' ? <><Field label="Ad soyad" name="ad_soyad" required /><PhoneField required /></> :
            customer ? <div className="selection"><strong>{customer.ad_soyad}</strong><button type="button" className="secondary" onClick={() => setCustomer(null)}>Değiştir</button></div> :
              <>
                <Search label="Müşteri adı veya telefonu ara" value={customerSearch} setValue={setCustomerSearch} />
                <PagedList key={customerSearch} interactive load={loadCustomers} empty="Müşteri bulunamadı." render={row =>
                  <li key={row.id}><button type="button" onClick={() => setCustomer(row)}><strong>{row.ad_soyad}</strong><span>{phoneMask(row.telefon)}</span></button></li>
                } />
              </>}
        </section>
        <section className="panel form"><h2>Tutar ve komisyon</h2>
          <Field label={operation === 'kiralama' ? 'Aylık kira (TL)' : 'Satış tutarı (TL)'} type="number" min="0" step="any" required value={amount} onChange={e => setAmount(e.target.value)} />
          <CommissionField label={operation === 'kiralama' ? 'Kiracı komisyonu (TL)' : 'Alıcı komisyonu (TL)'} value={buyer} setValue={setBuyer} amount={amount} rental={operation === 'kiralama'} />
          <CommissionField label={operation === 'kiralama' ? 'Mal sahibi komisyonu (TL)' : 'Satıcı komisyonu (TL)'} value={seller} setValue={setSeller} amount={amount} rental={operation === 'kiralama'} />
          <Field label="Danışman payı (%)" type="number" min="0" max="100" step="any" value={share} readOnly={!broker} onChange={e => setShare(e.target.value)} />
          <div aria-live="polite"><Details entries={[
            ['Toplam komisyon', money(total)], ['Danışman hakedişi', money(total * Number(share) / 100)],
            ['Ofis payı', money(total * (100 - Number(share)) / 100)],
          ]} /></div>
        </section>
        <section className="panel form">
          {advisorError && <Notice error>{advisorError}</Notice>}
          {broker && <Select label="Danışman" name="danisman_id" defaultValue={sale?.danisman_id ?? profile.id}
            options={{ [sale?.danisman_id ?? profile.id]: sale && sale.danisman_id !== profile.id ? 'Mevcut danışman' : profile.ad_soyad,
              ...Object.fromEntries((advisors ?? []).map(row => [row.id, row.ad_soyad])) }} />}
          <div className="fields">
            <Field label="Kapora tarihi" name="kapora_tarihi" type="date" defaultValue={sale?.kapora_tarihi ?? ''} />
            <Field label="Tapu tarihi" name="tapu_tarihi" type="date" defaultValue={sale?.tapu_tarihi ?? ''} />
          </div>
          <Select label="Durum" name="durum" options={editableSaleStatuses} defaultValue={sale?.durum ?? 'kapora'} />
          <label>Not<textarea name="notlar" defaultValue={sale?.notlar ?? ''} /></label>
        </section>
      </fieldset>
      {save.error && <Notice error>{save.error}</Notice>}
      <button className="primary" disabled={save.busy}>{save.busy ? 'Kaydediliyor…' : 'Satışı kaydet'}</button>
    </form>
  </>
}

function CommissionField({ label, value, setValue, amount, rental }: {
  label: string; value: string; setValue: (value: string) => void; amount: string; rental: boolean
}) {
  return <div className="form">
    <Field label={label} type="number" min="0" step="any" value={value} onChange={e => setValue(e.target.value)} />
    <div className="chips" role="group" aria-label={label + ' hızlı hesap'}>
      {[1, 2, 3].map(percent => <button key={percent} type="button" className="secondary" disabled={!amount}
        onClick={() => setValue((Number(amount) * percent / 100).toFixed(2))}>%{percent}</button>)}
      {rental && <button type="button" className="secondary" disabled={!amount} onClick={() => setValue(amount)}>1 kira bedeli</button>}
    </div>
  </div>
}

const correctionAmount = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 0, maximumFractionDigits: 20 })

export function SaleCorrectionHistory({ id }: { id: string }) {
  const load = useCallback(() => api.saleCorrections(id), [id])
  const { data, error } = useQuery(load)
  if (!data) return <Notice error={Boolean(error)}>{error ?? 'Düzeltme geçmişi yükleniyor…'}</Notice>
  if (!data.length) return null
  return <details>
    <summary><span className="sale-badge">Düzeltildi</span></summary>
    <ul className="form">
      {[...data].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(row => {
        const format = row.alan === 'danisman_payi_yuzde' ? (value: number) => '%' + value.toLocaleString('tr-TR', { maximumFractionDigits: 20 }) : correctionAmount.format
        return <li key={row.id}>
          <strong>{saleFinancialLabels[row.alan]} · {format(row.eski_deger)} → {format(row.yeni_deger)}</strong>
          <p>{row.gerekce}</p>
        </li>
      })}
    </ul>
  </details>
}

const approvalFields: SaleFinancialField[] = ['tutar', 'alici_komisyon', 'satici_komisyon', 'danisman_payi_yuzde']

function SaleReview({ sale, correction }: { sale: Sale; correction: boolean }) {
  const save = useSave()
  const navigate = useNavigate()
  const [values, setValues] = useState(() => ({
    tutar: String(sale.tutar), alici_komisyon: String(sale.alici_komisyon),
    satici_komisyon: String(sale.satici_komisyon), danisman_payi_yuzde: String(sale.danisman_payi_yuzde),
  }))
  const total = Number(values.alici_komisyon) + Number(values.satici_komisyon)
  const earnings = total * Number(values.danisman_payi_yuzde) / 100

  function submit(event: FormEvent<HTMLFormElement>) {
    const fields = formValues(event)
    void save.run(async () => {
      const reason = correction ? fields.text('gerekce') : undefined
      if (reason !== undefined && (reason.length < 3 || reason.length > 500)) {
        throw new Error('Gerekçe 3–500 karakter olmalıdır.')
      }
      const change: Partial<SaleApprovalValues> = {}
      for (const field of approvalFields) {
        const amount = Number(values[field])
        if (amount !== sale[field]) change[field] = amount
      }
      const date = fields.optional('tapu_tarihi')
      const notes = fields.optional('notlar')
      if (date !== sale.tapu_tarihi) change.tapu_tarihi = date
      if (notes !== sale.notlar) change.notlar = notes
      await api.reviewSale(sale.id, change, reason)
      navigate('/satislar/' + sale.id, { replace: true })
    })
  }

  return <>
    <Heading title={correction ? 'Satışı düzelt' : 'Satışı onayla'} />
    <form className="form" onSubmit={submit}>
      <fieldset className="panel form" disabled={save.busy}>
        <h2>{listingTitle(sale.portfoy?.baslik ?? 'Portföy')}</h2>
        {approvalFields.map(field => <Field key={field}
          label={saleFinancialLabels[field] + (field === 'danisman_payi_yuzde' ? ' (%)' : ' (TL)')}
          type="number" required min="0" max={field === 'danisman_payi_yuzde' ? '100' : undefined}
          step="any" value={values[field]} onChange={event => setValues({ ...values, [field]: event.target.value })} />)}
        <Field label="Tapu tarihi" name="tapu_tarihi" type="date" defaultValue={sale.tapu_tarihi ?? ''} />
        <label>Not<textarea name="notlar" defaultValue={sale.notlar ?? ''} /></label>
        {correction && <label>Gerekçe<textarea name="gerekce" minLength={3} maxLength={500} required /></label>}
        <div aria-live="polite"><Details entries={[
          ['Toplam komisyon', money(total)], ['Danışman hakedişi', money(earnings)], ['Ofis payı', money(total - earnings)],
        ]} /></div>
      </fieldset>
      {save.error && <Notice error>{save.error}</Notice>}
      <button className="primary" disabled={save.busy}>
        {save.busy ? 'Kaydediliyor…' : correction ? 'Düzeltmeyi kaydet' : 'Onayla ve tamamla'}
      </button>
    </form>
  </>
}
