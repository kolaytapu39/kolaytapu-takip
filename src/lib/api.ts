import type { ReportHome, ReportCount } from '../types'
import { groupShowingVisits } from './showing-visit'
import type { ShowingHomeInput } from '../types'
import { makeErrorReporter } from './error-reporting'
import { createClient, type Session } from '@supabase/supabase-js'
import type { Expense, ExpenseInput, OfficeIncome, RecurringExpense, RecurringExpenseInput } from '../types'
import type { Task, TaskInput } from '../types'
import type { AdvisorSale, AdvisorSaleRow, VisibleSale, VisibleSaleCorrection, DayRange, EarningsMonth, ExpectedEarningsMonth, ExpectedDeal, ExportRecords, Sale, SaleApprovalValues, SaleCorrection, SaleFinancialField, SaleInput, CalendarDayCount, CalendarPresentation, OfficeShowing, OfficeShowingRow } from '../types'
import type { LandDealInput, LandDealKind, LandDealPresentation, LandDealPresentationInput, LandDealPrivate, LandDealRecords } from '../types'
import type { Customer, Filters, OfficeCustomer, Profile, Property, PropertyOwner, PropertyWithListing, SahibindenImportResult, SahibindenImportRow, SahibindenListing, Showing, ShowingInput, ShowingProperty, ShowingPropertySort } from '../types'
import type { DueCustomer, SystemError, WhatsAppContact, WhatsAppTemplate } from '../types'
import { day, istanbulDay, istanbulMidnight, phoneDigits, requiredPhone, searchable, shiftDay } from './format'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const configured = Boolean(url && key)
// Supabase clears the hash when it consumes the email link.
const authHash = new URLSearchParams(window.location.hash.slice(1))
const authLinkType = authHash.get('type')
let setupAccessToken = authLinkType === 'invite' || authLinkType === 'recovery' ? authHash.get('access_token') : null
const supabase = createClient(url || 'https://example.invalid', key || 'unconfigured')
let reportingUser: string | undefined
const writeError = makeErrorReporter(async record => {
  await supabase.from('hata_kayitlari').insert(record)
})

function reportError(operation: string, error: unknown) {
  if (reportingUser && error) writeError(reportingUser, operation, error)
}

export function watchBrowserErrors() {
  window.addEventListener('error', event => reportError('window.onerror', event.error ?? event.message))
  window.addEventListener('unhandledrejection', event =>
    reportError('unhandledrejection', event.reason ?? 'Nedeni belirtilmeyen Promise hatası'))
}

export const pageSize = 50
const propertyColumns = 'id,portfoy_no,baslik,kategori,islem_tipi,mahalle,adres,ada_parsel,fiyat,m2,oda_sayisi,ilan_linki,sorumlu_id,durum,notlar,sahibinden_ilanlar(kapak_yolu,danisman_adi)'
const showingColumns = '*,musteri:musteriler(id,ad_soyad),portfoy:portfoyler(id,baslik,portfoy_no),danisman:profiles!gosterimler_danisman_id_fkey(ad_soyad)'
const profileColumns = 'id,ad_soyad,email,rol,aktif'
const taskColumns = '*,gorev_atayan_adi,danisman:profiles!gorevler_danisman_id_fkey(ad_soyad),musteri:musteriler(ad_soyad),portfoy:portfoyler(baslik,portfoy_no)'

function result<T>(data: T, error: { code?: string } | null, message = 'İşlem tamamlanamadı. Lütfen tekrar deneyin.'): T {
  if (error) throw new Error(message)
  return data
}

function requiredRow<T>(data: T | null, error: { code?: string } | null, message: string): T {
  if (error || data === null) throw new Error(message)
  return data
}

export function watchSession(callback: (session: Session | null, requiresPasswordSetup: boolean) => void) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    reportingUser = session?.user.id
    const requiresPasswordSetup = session !== null && (
      event === 'PASSWORD_RECOVERY' || session.access_token === setupAccessToken
    )
    if (requiresPasswordSetup || event === 'INITIAL_SESSION') setupAccessToken = null
    callback(session, requiresPasswordSetup)
  })
  return () => data.subscription.unsubscribe()
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  reportError('signIn', error)
  result(null, error, 'Giriş yapılamadı. E-posta adresinizi ve şifrenizi kontrol edin.')
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  reportError('signOut', error)
  result(null, error, 'Oturum kapatılamadı. Lütfen tekrar deneyin.')
}

export async function resetPassword(email: string) {
  const redirectTo = window.location.origin + import.meta.env.BASE_URL
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo })
  reportError('resetPassword', error)
  result(null, error, 'Şifre yenileme e-postası gönderilemedi. Lütfen tekrar deneyin.')
}

export async function changePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password, data: { sifre_degisti: true } })
  reportError('changePassword', error)
  result(null, error, 'Şifre değiştirilemedi. En az 8 karakterli yeni bir şifre deneyin.')
}

export async function updateProfileName(name: string) {
  const { error } = await supabase.rpc('profil_adimi_guncelle', { yeni_ad: name })
  reportError('updateProfileName/profil_adimi_guncelle', error)
  result(null, error, 'Ad soyad kaydedilemedi. Lütfen tekrar deneyin.')
}

export async function getProfile(id: string) {
  const { data, error } = await supabase.from('profiles').select(profileColumns).eq('id', id).single<Profile>()
  reportError('getProfile', error)
  const profile = result(data, error, 'Hesap bilgileri yüklenemedi.')
  if (profile?.rol !== 'broker') return profile
  const share = await supabase.rpc('broker_varsayilan_payi')
  reportError('getProfile/broker_varsayilan_payi', share.error)
  return { ...profile, varsayilan_danisman_payi_yuzde: result(share.data as number | null, share.error) }
}

export async function advisors() {
  const { data, error } = await supabase.rpc('ofis_danismanlari')
  reportError('advisors/ofis_danismanlari', error)
  if (error || !Array.isArray(data)) throw new Error('Danışmanlar yüklenemedi.')
  return data as Pick<Profile, 'id' | 'ad_soyad'>[]
}

interface Page<T> {
  items: T[]
  next: number | null
}

async function searchPage<T>(offset: number, term: string, fields: (row: T) => (string | null)[], fetch: (from: number) => Promise<T[]>, matches?: (row: T) => boolean): Promise<Page<T>> {
  const items: T[] = []
  const needle = searchable(term)
  for (let from = offset; ; from += pageSize) {
    const rows = await fetch(from)
    for (const [index, row] of rows.entries()) {
      if ((!matches || matches(row)) && (!needle || fields(row).some(value => searchable(value ?? '').includes(needle)))) items.push(row)
      if (items.length === pageSize) {
        return { items, next: index + 1 < rows.length || rows.length === pageSize ? from + index + 1 : null }
      }
    }
    if (rows.length < pageSize) return { items, next: null }
  }
}

export function properties(filters: Filters, offset: number, matchesAdvisor?: (row: PropertyWithListing) => boolean) {
  return searchPage<PropertyWithListing>(offset, filters.search ?? '', row => [row.portfoy_no, row.baslik, row.mahalle], async from => {
    let query = supabase.from('portfoyler').select(propertyColumns)
    if (filters.category) query = query.eq('kategori', filters.category)
    if (filters.operation) query = query.eq('islem_tipi', filters.operation)
    if (filters.status) query = query.eq('durum', filters.status)
    const { data, error } = await query.order('created_at', { ascending: false }).order('id').range(from, from + pageSize - 1).returns<PropertyWithListing[]>()
    reportError('properties', error)
    return result(data ?? [], error, 'Portföyler yüklenemedi.')
  }, matchesAdvisor)
}

export async function showingProperties(filters: { advisor: string | null; search: string; sort: ShowingPropertySort; sold: boolean }, offset: number) {
  const query = supabase.rpc('gosterim_portfoyleri', {
    p_danisman: filters.advisor, p_arama: searchable(filters.search), p_satilanlar: filters.sold,
  }).select('id,portfoy_no,baslik,fiyat,sorumlu_id,durum,kapak_yolu,ilan_danisman_adi,tamamlandi,fiyatsiz,created_at')
    .order('tamamlandi')
  if (filters.sort === 'newest') query.order('fiyatsiz')
  else query.order('fiyat', { ascending: filters.sort === 'price-asc', nullsFirst: false })
  const { data, error } = await query.order('created_at', { ascending: false }).order('id')
    .range(offset, offset + pageSize - 1)
  reportError('showingProperties', error)
  const items = result(Array.isArray(data) ? data as ShowingProperty[] : [], error, 'Portföyler yüklenemedi.')
  return { items, next: items.length === pageSize ? offset + pageSize : null }
}

export function customers(filters: Filters, offset: number) {
  const search = filters.search?.trim() ?? ''
  const term = /^[+\d\s()-]+$/.test(search) ? phoneDigits(search) : search
  return searchPage<Customer>(offset, term, row => [row.ad_soyad, row.telefon, phoneDigits(row.telefon)], async from => {
    let query = supabase.from('musteriler').select('*')
    if (filters.status) query = query.eq('durum', filters.status)
    if (filters.interest) query = query.eq('sicaklik', filters.interest)
    if (filters.advisor) query = query.eq('danisman_id', filters.advisor)
    if (filters.overdue) query = query.lte('sonraki_takip', day(filters.overdue === 'today' ? 0 : -1))
    const { data, error } = await query.order(filters.overdue ? 'sonraki_takip' : 'created_at', { ascending: Boolean(filters.overdue) })
      .order('id').range(from, from + pageSize - 1).returns<Customer[]>()
    reportError('customers', error)
    return result(data ?? [], error, 'Müşteriler yüklenemedi.')
  })
}

const officeCustomerColumns = 'id,ad_soyad,aradigi,islem_tipi,butce_min,butce_max,bolge_tercihi,oda_tercihi,sicaklik,durum,danisman_id,danisman_adi,benim,created_at'

export async function officeCustomers(property?: Pick<Property, 'kategori' | 'islem_tipi'>) {
  const rows: OfficeCustomer[] = []
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase.rpc('ofis_musterileri').select(officeCustomerColumns)
    if (property) {
      query = query.eq('durum', 'aktif').eq('aradigi', property.kategori)
        .eq('islem_tipi', property.islem_tipi === 'satilik' ? 'satin_alma' : 'kiralama')
    }
    const { data, error } = await query.order('created_at', { ascending: false }).order('id')
      .range(offset, offset + pageSize - 1)
    reportError('officeCustomers', error)
    if (error || !Array.isArray(data)) throw new Error('Ofis müşterileri yüklenemedi.')
    const page = data as unknown as OfficeCustomer[]
    rows.push(...page)
    if (page.length < pageSize) return rows
  }
}

export async function getProperty(id: string) {
  const [property, owner] = await Promise.all([
    supabase.from('portfoyler').select(propertyColumns).eq('id', id).single<PropertyWithListing>(),
    supabase.rpc('portfoy_mal_sahibi', { portfoy: id }).maybeSingle<PropertyOwner>(),
  ])
  reportError('getProperty', property.error)
  reportError('getProperty/portfoy_mal_sahibi', owner.error)
  return {
    property: requiredRow(property.data, property.error, 'Portföy bulunamadı veya erişim izniniz yok.'),
    owner: result(owner.data, owner.error),
  }
}

export async function getCustomer(id: string) {
  const { data, error } = await supabase.from('musteriler').select('*,son_gosterilen_portfoy')
    .eq('id', id).single<Customer & WhatsAppContact>()
  reportError('getCustomer', error)
  return result(data, error, 'Müşteri bulunamadı veya erişim izniniz yok.')
}

export async function saveProperty(values: Partial<Property> & PropertyOwner, id?: string) {
  const table = supabase.from('portfoyler')
  const query = id ? table.update(values).eq('id', id) : table.insert(values)
  const { data, error } = await query.select('id').single<{ id: string }>()
  reportError('saveProperty', error)
  return requiredRow(data, error, 'Portföy kaydedilemedi. Bilgileri ve erişim izninizi kontrol edin.')
}

export async function saveCustomer(values: Partial<Customer> & Pick<Customer, 'ad_soyad' | 'telefon'>, id?: string, previousPhone?: string) {
  const telefon = requiredPhone(values.telefon)
  async function checkOwner() {
    const { data, error } = await supabase.rpc('musteri_telefon_kontrol', { tel: telefon })
    reportError('saveCustomer/musteri_telefon_kontrol', error)
    const name = result(data, error, 'Telefon numarası kontrol edilemedi.')
    if (name) throw new Error('Bu numara ' + name + ' adına kayıtlı.')
  }
  if (telefon !== previousPhone) await checkOwner()
  const table = supabase.from('musteriler')
  const query = id ? table.update({ ...values, telefon }).eq('id', id) : table.insert({ ...values, telefon })
  const { data, error } = await query.select('id').single<{ id: string }>()
  reportError('saveCustomer', error)
  if (error?.code === '23505') {
    await checkOwner()
    throw new Error('Bu telefon numarası zaten kayıtlı.')
  }
  return requiredRow(data, error, 'Müşteri kaydedilemedi. Bilgileri ve erişim izninizi kontrol edin.')
}

export async function myTodayShowings(advisor: string, offset: number): Promise<Page<Showing> & { count: number | null }> {
  const today = day()
  const query = supabase.from('gosterimler').select(showingColumns, { count: 'exact' }).eq('danisman_id', advisor)
    .gte('tarih', istanbulMidnight(today)).lt('tarih', istanbulMidnight(shiftDay(today, 1)))
  const { data, error, count } = await query.order('tarih', { ascending: false }).order('id').range(offset, offset + pageSize - 1).returns<Showing[]>()
  reportError('myTodayShowings', error)
  const items = result(data ?? [], error, 'Gösterimler yüklenemedi.')
  return { items, count, next: count !== null && offset + items.length < count ? offset + items.length : null }
}

export async function getShowing(id: string, advisor: string) {
  const { data, error } = await supabase.from('gosterimler').select(showingColumns)
    .eq('id', id).eq('danisman_id', advisor).maybeSingle<Showing>()
  reportError('getShowing', error)
  return result(data, error, 'Gösterim yüklenemedi.')
}

export async function saveShowing(values: ShowingInput, id: string) {
  const { data, error } = await supabase.from('gosterimler').update(values).eq('id', id)
    .select('id').single<{ id: string }>()
  reportError('saveShowing', error)
  return requiredRow(data, error, 'Gösterim kaydedilemedi. Müşteriyi ve portföyü kontrol edin.')
}

export async function saveShowingVisit(
  values: Pick<ShowingInput, 'musteri_id' | 'tarih' | 'takip_tarihi' | 'notlar'>,
  homes: ShowingHomeInput[],
) {
  const { data, error } = await supabase.rpc('gosterimleri_kaydet', {
    p_musteri: values.musteri_id, p_tarih: values.tarih,
    p_takip_tarihi: values.takip_tarihi, p_notlar: values.notlar, p_evler: homes,
  }).returns<string>()
  reportError('saveShowingVisit', error)
  return { id: requiredRow(data, error, 'Gösterim kaydedilemedi. Müşteriyi ve evleri kontrol edin.') }
}

export async function showingVisitHomes(visitId: string, customerId: string, advisorId: string) {
  const { data, error } = await supabase.from('gosterimler').select('disaridan_adres,portfoy:portfoyler(baslik)')
    .eq('ziyaret_id', visitId).eq('musteri_id', customerId).eq('danisman_id', advisorId)
    .order('ziyaret_sirasi').returns<{ disaridan_adres: string | null; portfoy: { baslik: string } | null }[]>()
  reportError('showingVisitHomes', error)
  return result(data ?? [], error, 'Gösterilen evler yüklenemedi.')
}

export async function deleteRecord(table: 'portfoyler' | 'musteriler' | 'gosterimler', id: string) {
  const { error } = await supabase.from(table).delete().eq('id', id).select('id').single()
  reportError('deleteRecord', error)
  result(null, error, 'Kayıt silinemedi.')
}

const listingsTable = 'sahibinden_ilanlar'
const listingCovers = supabase.storage.from('ilan-kapaklari')

export async function sahibindenListings(filters: Filters, offset: number) {
  let query = supabase.from(listingsTable).select('*', { count: 'exact' })
  if (filters.status !== 'all') query = query.eq('aktif', filters.status !== 'inactive')
  if (filters.category) query = query.eq('emlak_turu', filters.category)
  if (filters.operation) query = query.eq('islem_turu', filters.operation)
  if (filters.advisor) query = query.eq('danisman_adi', filters.advisor)
  const term = searchable(filters.search ?? '').replace(/[%_*\\]/g, ' ').trim()
  if (term) query = query.ilike('arama_metin', '%' + term + '%')
  const { data, error, count } = await query.order('ilk_gorulme', { ascending: false })
    .order('id').range(offset, offset + pageSize - 1).returns<SahibindenListing[]>()
  reportError('sahibindenListings', error)
  const items = result(data ?? [], error, 'İlanlar yüklenemedi.')
  return { items, count, next: offset + items.length < (count ?? 0) ? offset + items.length : null }
}

export async function getSahibindenListing(id: string) {
  const { data, error } = await supabase.from(listingsTable).select('*').eq('id', id).single<SahibindenListing>()
  reportError('getSahibindenListing', error)
  return requiredRow(data, error, 'İlan bulunamadı veya yüklenemedi.')
}

export async function sahibindenFilterValues() {
  const fields = 'danisman_adi,emlak_turu,islem_turu'
  type Values = Pick<SahibindenListing, 'danisman_adi' | 'emlak_turu' | 'islem_turu'>
  const names = new Set<string>()
  const categories = new Set<string>()
  const operations = new Set<string>()
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase.from(listingsTable).select(fields)
      .order('id').range(from, from + pageSize - 1).returns<Values[]>()
    reportError('sahibindenFilterValues', error)
    const rows = result(data ?? [], error, 'İlan filtreleri yüklenemedi.')
    for (const row of rows) {
      if (row.danisman_adi) names.add(row.danisman_adi)
      if (row.emlak_turu) categories.add(row.emlak_turu)
      if (row.islem_turu) operations.add(row.islem_turu)
    }
    if (rows.length < pageSize) return { names: [...names], categories: [...categories], operations: [...operations] }
  }
}

export async function sahibindenAdvisorNames() {
  const [values, profiles] = await Promise.all([sahibindenFilterValues(), advisors()])
  return [...new Set([...values.names, ...profiles.map(profile => profile.ad_soyad)])]
}

export async function assignSahibindenAdvisor(id: string, name: string | null) {
  const { data, error } = await supabase.from(listingsTable).update({ danisman_adi: name }).eq('id', id).select('id').single()
  reportError('assignSahibindenAdvisor', error)
  requiredRow(data, error, 'Danışman kaydedilemedi.')
}

export async function existingSahibindenCovers(listings: Pick<SahibindenImportRow, 'kaynak_kodu' | 'baslik'>[]) {
  const { data, error } = await supabase.rpc('sahibinden_mevcut_kapaklar', { ilanlar: listings })
  reportError('existingSahibindenCovers/sahibinden_mevcut_kapaklar', error)
  if (error || !Array.isArray(data)) throw new Error('Mevcut kapak bilgileri yüklenemedi.')
  const covers = data as { kaynak_kodu: string; kapak_kaynak_adi: string }[]
  return new Map(covers.map(row => [row.kaynak_kodu, row.kapak_kaynak_adi]))
}

export function sahibindenCoverUrl(path: string) {
  return listingCovers.getPublicUrl(path).data.publicUrl
}

export async function uploadSahibindenCover(path: string, cover: Blob) {
  const { error } = await listingCovers.upload(path, cover, { upsert: true, contentType: 'image/jpeg', cacheControl: '60' })
  reportError('uploadSahibindenCover', error)
  if (error) throw new Error('Kapak fotoğrafı yüklenemedi. Lütfen tekrar deneyin.')
}

export async function importSahibindenListings(listings: SahibindenImportRow[]) {
  const { data, error } = await supabase.rpc('sahibinden_ice_aktar', { ilanlar: listings })
  reportError('importSahibindenListings/sahibinden_ice_aktar', error)
  return requiredRow(data as SahibindenImportResult | null, error, 'İlanlar içe aktarılamadı. Lütfen tekrar deneyin.')
}

const dealPhoneColumn = { arsalar: 'sahip_tel', muteahhitler: 'telefon' } as const

const dealColumns = 'id,talepler,kaynak,durum,danisman_id,created_at,updated_at,created_by,danisman_adi,benim,'
const dealOfficeColumns = {
  arsalar: dealColumns + 'mahalle,ada,parsel,arsa_m2,imar_durumu,kat_adedi,emsal,taks,taban_oturumu_m2,normal_kat_m2,toplam_insaat_m2,islem_turu,fiyat,talep_metni,sahip_ad',
  muteahhitler: dealColumns + 'ad_soyad,firma,aranan_bolgeler,min_m2,max_m2,max_sahibe_oran,tercih_kat_adedi',
}
const presentationColumns = 'id,arsa_id,muteahhit_id,tarih,sonuc,teklif_oran,danisman_id,notlar,created_at,updated_at,created_by,'
  + 'mahalle,ada,parsel,islem_turu,fiyat,talep_metni,muteahhit_adi,firma,danisman_adi'

export async function landDealRecords<K extends LandDealKind>(kind: K, owner?: Profile): Promise<LandDealRecords[K][]> {
  const rows: LandDealRecords[K][] = []
  for (let offset = 0; ; offset += pageSize) {
    const table = 'kk_' + kind
    // Own records use the same RLS-protected table access as customers.
    const base = owner
      ? supabase.from(table).select('*').eq('danisman_id', owner.id)
      : supabase.rpc(table + '_ofis').select(dealOfficeColumns[kind])
    const { data, error } = await base.order('created_at', { ascending: false }).order('id')
      .range(offset, offset + pageSize - 1)
    reportError('landDealRecords', error)
    if (error || !Array.isArray(data)) throw new Error('Kat karşılığı kayıtları yüklenemedi.')
    const page = data as unknown as LandDealRecords[K][]
    rows.push(...(owner ? page.map(row => ({ ...row, danisman_adi: owner.ad_soyad, benim: true })) : page))
    if (page.length < pageSize) return rows
  }
}

export async function landDealRecord<K extends LandDealKind>(kind: K, id: string, profile: Profile) {
  const { data, error } = await supabase.rpc('kk_' + kind + '_ofis').select(dealOfficeColumns[kind]).eq('id', id).maybeSingle<LandDealRecords[K]>()
  reportError('landDealRecord', error)
  const row = requiredRow(data, error, 'Kat karşılığı kaydı bulunamadı.')
  if (!row.benim && profile.rol !== 'broker') return { row, contact: null }

  const phone = dealPhoneColumn[kind]
  const { data: contact, error: contactError } = await supabase.from('kk_' + kind)
    .select(`telefon:${phone},notlar`).eq('id', id).maybeSingle<LandDealPrivate>()
  reportError('landDealRecord', contactError)
  return { row, contact: result(contact, contactError, 'İletişim bilgileri yüklenemedi.') }
}

export async function saveLandDeal<K extends LandDealKind>(kind: K, input: LandDealInput<K>, phone: string | null, id?: string) {
  const table = supabase.from('kk_' + kind)
  const payload = { ...input, [dealPhoneColumn[kind]]: phone ? requiredPhone(phone) : null }
  const query = id ? table.update(payload).eq('id', id) : table.insert(payload)
  const { data, error } = await query.select('id').single<{ id: string }>()
  reportError('saveLandDeal', error)
  return requiredRow(data, error, 'Kat karşılığı kaydı kaydedilemedi.')
}

export async function landDealPresentations(offset: number, arsa?: string, muteahhit?: string) {
  const { data, error } = await supabase.rpc('kk_sunumlar_ofis', { p_arsa: arsa, p_muteahhit: muteahhit })
    .select(presentationColumns).order('tarih', { ascending: false }).order('created_at', { ascending: false }).order('id')
    .range(offset, offset + pageSize - 1)
  reportError('landDealPresentations/kk_sunumlar_ofis', error)
  if (error || !Array.isArray(data)) throw new Error('Sunumlar yüklenemedi.')
  const items = data as unknown as LandDealPresentation[]
  return { items, next: items.length === pageSize ? offset + pageSize : null }
}

export async function hasLandDealPresentation(arsa: string, muteahhit: string) {
  const { data, error } = await supabase.rpc('kk_sunumlar_ofis', { p_arsa: arsa, p_muteahhit: muteahhit })
    .select('id').limit(1)
  reportError('hasLandDealPresentation/kk_sunumlar_ofis', error)
  return result(Array.isArray(data) && data.length > 0, error, 'Önceki sunumlar kontrol edilemedi.')
}

export async function saveLandDealPresentation(input: LandDealPresentationInput) {
  const { error } = await supabase.from('kk_sunumlar').insert(input)
  reportError('saveLandDealPresentation', error)
  result(null, error, 'Sunum kaydedilemedi.')
}

const officeShowingColumns = 'id,tarih,portfoy_id,disaridan_adres,musteri_id,musteri_adi,danisman_id,danisman_adi,' +
  'ilgi,musteri_yorumu,sonuc,teklif_tutari,takip_tarihi,notlar,portfoy_no,portfoy_baslik,portfoy_mahalle,kapak_yolu,benim'

function officeShowingsQuery(
  filters: { start?: string; end?: string; property?: string; customer?: string },
  options?: { head?: boolean; count: 'exact' },
) {
  const { start, end, property, customer } = filters
  return supabase.rpc('ofis_gosterimleri', { p_bas: start, p_bit: end, p_portfoy: property, p_musteri: customer }, options)
}

function officeShowing(row: OfficeShowingRow): OfficeShowing {
  const { portfoy_id, portfoy_baslik, portfoy_no, portfoy_mahalle, kapak_yolu } = row
  return {
    ...row,
    musteri: { id: row.musteri_id, ad_soyad: row.musteri_adi },
    danisman: { ad_soyad: row.danisman_adi },
    portfoy: portfoy_id && portfoy_baslik !== null && portfoy_no !== null
      ? { id: portfoy_id, baslik: portfoy_baslik, portfoy_no, mahalle: portfoy_mahalle, kapak_yolu }
      : null,
  }
}

export async function officeShowings(filters: { property?: string; customer?: string }, offset: number): Promise<Page<OfficeShowing> & { count: number | null }> {
  const { data, error, count } = await officeShowingsQuery(filters, { count: 'exact' }).select(officeShowingColumns)
    .order('tarih', { ascending: false }).order('id').range(offset, offset + pageSize - 1)
  reportError('officeShowings', error)
  if (error || !Array.isArray(data)) throw new Error('Ofis gösterimleri yüklenemedi.')
  return {
    items: (data as unknown as OfficeShowingRow[]).map(officeShowing),
    count,
    next: count !== null && offset + data.length < count && data.length > 0 ? offset + data.length : null,
  }
}

export async function officeCustomerShowingVisits(customer: string, offset: number) {
  const first = await officeShowings({ customer }, offset)
  const rows = first.items
  const lastTime = rows.at(-1)?.tarih
  let next = first.next
  // Keep all rows at the page boundary together, including visits with the same time.
  while (next !== null && lastTime) {
    const page = await officeShowings({ customer }, next)
    const boundary = page.items.findIndex(row => row.tarih !== lastTime)
    if (boundary >= 0) {
      rows.push(...page.items.slice(0, boundary))
      next += boundary
      break
    }
    rows.push(...page.items)
    next = page.next
  }
  return { items: groupShowingVisits(rows), next }
}

export async function recentlyShownCustomers(today: string) {
  const showings = await allPages(async offset => {
    const { data, error } = await officeShowingsQuery({
      start: istanbulMidnight(shiftDay(today, -13)), end: istanbulMidnight(shiftDay(today, 1)),
    }).select(officeShowingColumns).order('tarih', { ascending: false }).order('id')
      .range(offset, offset + pageSize - 1).returns<OfficeShowingRow[]>()
    reportError('recentlyShownCustomers/ofis_gosterimleri', error)
    return result(data ?? [], error, 'Son gösterilen müşteriler yüklenemedi.')
  })
  const latest = new Map<string, OfficeShowingRow>()
  for (const showing of showings) {
    if (!latest.has(showing.musteri_id)) latest.set(showing.musteri_id, showing)
  }

  const ids = [...latest.keys()]
  const details = new Map<string, OfficeCustomer>()
  const phones = new Map<string, string>()
  for (let offset = 0; offset < ids.length; offset += pageSize) {
    const batch = ids.slice(offset, offset + pageSize)
    const [office, privateRows] = await Promise.all([
      supabase.rpc('ofis_musterileri').select(officeCustomerColumns).in('id', batch),
      supabase.from('musteriler').select('id,telefon').in('id', batch).returns<Pick<Customer, 'id' | 'telefon'>[]>(),
    ])
    reportError('recentlyShownCustomers/ofis_musterileri', office.error)
    reportError('recentlyShownCustomers/telefon', privateRows.error)
    const officeRows = result((office.data ?? []) as unknown as OfficeCustomer[], office.error, 'Müşteri bilgileri yüklenemedi.')
    for (const row of officeRows) details.set(row.id, row)
    for (const row of result(privateRows.data ?? [], privateRows.error, 'Müşteri telefonları yüklenemedi.')) phones.set(row.id, row.telefon)
  }

  return [...latest.values()].map(showing => ({
    showing: officeShowing(showing), customer: details.get(showing.musteri_id), phone: phones.get(showing.musteri_id),
  }))
}

export async function getOfficeShowing(id: string, timestamp: string | null) {
  const time = timestamp && Date.parse(timestamp)
  const filters = typeof time === 'number' && Number.isFinite(time)
    ? { start: new Date(time).toISOString(), end: new Date(time + 1).toISOString() }
    : {}
  const { data, error } = await officeShowingsQuery(filters).select(officeShowingColumns).eq('id', id).maybeSingle<OfficeShowingRow>()
  reportError('getOfficeShowing', error)
  return officeShowing(requiredRow(data, error, 'Gösterim bulunamadı veya erişim izniniz yok.'))
}

async function allPages<T>(fetchPage: (offset: number) => Promise<T[]>) {
  const items: T[] = []
  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchPage(offset)
    items.push(...page)
    if (page.length < pageSize) return items
  }
}

export async function calendarDay(date: string, advisorIds: string[]) {
  const end = shiftDay(date, 1)
  const [showings, presentations] = await Promise.all([
    allPages(async offset => {
      const query = officeShowingsQuery({ start: istanbulMidnight(date), end: istanbulMidnight(end) })
        .select(officeShowingColumns)
      if (advisorIds.length) query.in('danisman_id', advisorIds)
      const { data, error } = await query.order('tarih').order('id').range(offset, offset + pageSize - 1)
      reportError('calendarDay/ofis_gosterimleri', error)
      if (error || !Array.isArray(data)) throw new Error('Takvim gösterimleri yüklenemedi.')
      return (data as unknown as OfficeShowingRow[]).map(officeShowing)
    }),
    allPages(async offset => {
      // Sunum tarihi saat içermeyen bir SQL date alanıdır.
      const query = supabase.rpc('kk_sunumlar_ofis', {})
        .select('id,tarih,danisman_id,created_at,mahalle,ada,parsel,muteahhit_adi,danisman_adi,sonuc').eq('tarih', date)
      if (advisorIds.length) query.in('danisman_id', advisorIds)
      const { data, error } = await query.order('created_at').order('id')
        .range(offset, offset + pageSize - 1)
      reportError('calendarDay/kk_sunumlar_ofis', error)
      if (error || !Array.isArray(data)) throw new Error('Takvim sunumları yüklenemedi.')
      return data as CalendarPresentation[]
    }),
  ])
  return { showings, presentations }
}

export async function calendarCounts(start: string, end: string, advisorIds: string[], includeAdvisors: boolean) {
  const columns = includeAdvisors
    ? 'id,tarih,danisman_id,danisman_adi'
    : 'id,tarih,danisman_id'
  const rows = await allPages(async offset => {
    const query = officeShowingsQuery({ start: istanbulMidnight(start), end: istanbulMidnight(end) }).select(columns)
    if (advisorIds.length) query.in('danisman_id', advisorIds)
    const { data, error } = await query.order('tarih').order('id').range(offset, offset + pageSize - 1)
    reportError('calendarCounts', error)
    if (error || !Array.isArray(data)) throw new Error('Takvim gösterim sayıları yüklenemedi.')
    return data as unknown as ({ tarih: string } & Partial<Pick<OfficeShowingRow, 'danisman_id' | 'danisman_adi'>>)[]
  })
  const counts = new Map<string, CalendarDayCount>()
  for (const row of rows) {
    const date = istanbulDay(new Date(row.tarih))
    const entry = counts.get(date) ?? { count: 0, advisors: [] }
    entry.count++
    const advisorId = row.danisman_id
    if (includeAdvisors && advisorId && !entry.advisors.some(advisor => advisor.id === advisorId)) {
      entry.advisors.push({ id: advisorId, name: row.danisman_adi ?? 'Danışman' })
    }
    counts.set(date, entry)
  }
  return counts
}

export async function calendarRecentCounts(today: string) {
  const yesterday = shiftDay(today, -1)
  async function count(start: string, end: string) {
    const { count, error } = await officeShowingsQuery({ start: istanbulMidnight(start), end: istanbulMidnight(end) },
      { head: true, count: 'exact' }).select('id')
    reportError('calendarRecentCounts', error)
    return requiredRow(count, error, 'Takvim özeti yüklenemedi.')
  }
  const [previous, current] = await Promise.all([
    count(yesterday, today),
    count(today, shiftDay(today, 1)),
  ])
  return { yesterday: previous, today: current }
}

const saleColumns = `*,portfoy:portfoyler(${propertyColumns}),musteri:musteriler(id,ad_soyad)`

const advisorSaleColumns = 'id,portfoy_id,portfoy_baslik,kapak_yolu,musteri_id,musteri_adi,islem_tipi,tutar,durum,kapora_tarihi,tapu_tarihi,tamamlanma_tarihi,created_at,danisman_hakedis,notlar,duzeltildi,beklenen_tarih,tahsil_tarihi'

function advisorSalesQuery() {
  return supabase.rpc('danisman_satislarim').select(advisorSaleColumns)
}

function advisorSale(row: AdvisorSaleRow, portfoy: PropertyWithListing | null = null): AdvisorSale {
  return { ...row, portfoy,
    musteri: row.musteri_id && row.musteri_adi !== null ? { id: row.musteri_id, ad_soyad: row.musteri_adi } : null,
  }
}

export async function sales(filters: { status?: string; advisor?: string; start?: string; end?: string; pending?: boolean; completed?: DayRange; expected?: { start?: string; end?: string; after?: string } }, offset: number, broker: boolean) {
  const query = broker ? supabase.from('satis_komisyonlari').select(saleColumns) : advisorSalesQuery()
  if (filters.status) query.eq('durum', filters.status)
  if (filters.pending) query.eq('durum', 'onay_bekliyor')
  if (filters.expected) {
    query.eq('durum', 'onaylandi')
    if (filters.expected.start) query.gte('beklenen_tarih', filters.expected.start)
    if (filters.expected.end) query.lt('beklenen_tarih', filters.expected.end)
    if (filters.expected.after) query.gt('beklenen_tarih', filters.expected.after)
    query.order('beklenen_tarih')
  }
  if (filters.completed) query.eq('durum', 'tamamlandi')
    .gte('tamamlanma_tarihi', istanbulMidnight(filters.completed.start))
    .lt('tamamlanma_tarihi', istanbulMidnight(filters.completed.end))
  if (broker && filters.advisor) query.eq('danisman_id', filters.advisor)
  if (filters.start) query.gte('created_at', istanbulMidnight(filters.start))
  if (filters.end) query.lt('created_at', istanbulMidnight(shiftDay(filters.end, 1)))
  const { data, error } = await query.order('created_at', { ascending: false }).order('id')
    .range(offset, offset + pageSize - 1)
  reportError('sales', error)
  const rows = result(Array.isArray(data) ? data as (Sale | AdvisorSaleRow)[] : [], error, 'İşlemler yüklenemedi.')
  const items = rows.map(row => 'portfoy_baslik' in row ? advisorSale(row) : row)
  return { items, next: items.length === pageSize ? offset + pageSize : null }
}

export async function getSale(id: string, broker: boolean): Promise<VisibleSale> {
  const missing = 'İşlem bulunamadı veya erişim izniniz yok.'
  if (broker) {
    const { data, error } = await supabase.from('satis_komisyonlari').select(saleColumns).eq('id', id).single<Sale>()
    reportError('getSale', error)
    return requiredRow(data, error, missing)
  }

  const { data, error } = await advisorSalesQuery().eq('id', id).single<AdvisorSaleRow>()
  reportError('getSale/danisman_satislarim', error)
  const row = requiredRow(data, error, missing)
  const property = await supabase.from('portfoyler').select(propertyColumns).eq('id', row.portfoy_id).maybeSingle<PropertyWithListing>()
  reportError('getSale/portfoyler', property.error)
  return advisorSale(row, result(property.data, property.error))
}

const correctionColumns = 'id,satis_id,created_at,duzelten_id,alan,eski_deger,yeni_deger,gerekce'

export async function pendingSaleCount() {
  const { count, error } = await supabase.from('satis_komisyonlari').select('id', { count: 'exact', head: true })
    .eq('durum', 'onay_bekliyor')
  reportError('pendingSaleCount', error)
  return requiredRow(count, error, 'Onay bekleyen satış sayısı yüklenemedi.')
}

export async function earningsSummary(range?: DayRange, advisor?: string) {
  type Row = Omit<EarningsMonth & ExpectedEarningsMonth, 'ay'> & { ay: string | null; onay_bekleyen_adet: number }
  const dates = { p_bas: range?.start, p_bit: range?.end }
  const query = advisor === 'mine' || advisor === 'office'
    ? supabase.rpc('broker_kazanc_ozeti', { ...dates, p_ofis: advisor === 'office' })
    : supabase.rpc('kazanc_ozeti', { ...dates, p_danisman: advisor })
  const { data, error } = await query
    .select('ay,satis_adedi,toplam_komisyon,danisman_hakedis,ofis_payi,beklenen,satis_hakedis,kiralama_hakedis,beklenen_ofis_payi,beklenen_adet,onay_bekleyen_adet').order('ay')
  reportError('earningsSummary', error)
  const rows = result(Array.isArray(data) ? data as Row[] : [], error, 'Kazanç özeti yüklenemedi.')
  return {
    months: rows.flatMap(row => row.ay ? [{ ...row, ay: row.ay }] : []),
    pending: rows.find(row => row.ay === null)?.onay_bekleyen_adet ?? 0,
  }
}

export async function saleCorrections(id: string, broker: boolean): Promise<VisibleSaleCorrection[]> {
  if (broker) return tableRows<SaleCorrection>('satis_duzeltmeleri', correctionColumns, query => query.eq('satis_id', id))
  return allPages(async offset => {
    const { data, error } = await supabase.rpc('satis_duzeltme_gecmisim', { p_satis: id })
      .select('id,created_at,alan,eski_deger,yeni_deger,gerekce').order('id')
      .range(offset, offset + pageSize - 1)
    reportError('saleCorrections/satis_duzeltme_gecmisim', error)
    return result(Array.isArray(data) ? data as VisibleSaleCorrection[] : [], error, 'Düzeltme geçmişi yüklenemedi.')
  })
}

export async function reviewSale(id: string, values: Partial<SaleApprovalValues>, reason?: string) {
  const operation = reason === undefined ? 'satis_onayla' : 'satis_duzelt'
  const args = { p_satis: id, p_degerler: values }
  const { error } = await supabase.rpc(operation, reason === undefined ? args : { ...args, p_gerekce: reason })
  reportError(operation, error)
  result(null, error, 'Satış güncellenemedi. Durumu ve girdiğiniz değerleri kontrol edin.')
}

type SaleWrite = Omit<SaleInput, 'danisman_payi_yuzde' | 'alici_komisyon' | 'satici_komisyon'> &
  Partial<Pick<SaleInput, 'danisman_payi_yuzde' | 'alici_komisyon' | 'satici_komisyon'>>

export async function saveSale(values: SaleWrite, broker: boolean, id?: string) {
  const message = 'İşlem kaydedilemedi. Durumu, seçili müşteriyi ve erişim izninizi kontrol edin.'
  if (!broker) {
    const { danisman_id: advisorId, ...fields } = values
    if (!advisorId) throw new Error(message)
    const { data, error } = await supabase.rpc('danisman_satis_kaydet', { p_satis: id ?? null, p_degerler: fields })
    reportError('saveSale/danisman_satis_kaydet', error)
    return { id: requiredRow(data as string | null, error, message) }
  }
  const table = supabase.from('satislar')
  const query = id ? table.update(values).eq('id', id) : table.insert(values)
  const { data, error } = await query.select('id').single<{ id: string }>()
  reportError('saveSale', error)
  return requiredRow(data, error, message)
}

interface RowFilters {
  gte(column: string, value: string): RowFilters
  lt(column: string, value: string): RowFilters
  eq(column: string, value: string): RowFilters
  not(column: string, operator: string, value: null): RowFilters
}

async function tableRows<T>(table: string, columns: string, filters: (query: RowFilters) => void = () => {}) {
  return allPages(async offset => {
    const query = supabase.from(table).select(columns)
    filters(query)
    const { data, error } = await query.order('id').range(offset, offset + pageSize - 1).returns<T[]>()
    reportError('tableRows/' + table, error)
    return result(data ?? [], error, 'Kayıtlar yüklenemedi. Lütfen tekrar deneyin.')
  })
}

type CompletedSale = Pick<Sale, 'danisman_id' | 'islem_tipi' | 'tutar' | 'danisman_hakedis'> &
  Partial<Pick<Sale, 'toplam_komisyon' | 'ofis_payi'>>

export function completedSales(range: DayRange, ownAdvisor?: string): Promise<CompletedSale[]> {
  const start = istanbulMidnight(range.start)
  const end = istanbulMidnight(range.end)
  if (ownAdvisor) {
    return allPages(async offset => {
      const { data, error } = await supabase.rpc('danisman_satislarim')
        .select('id,islem_tipi,tutar,danisman_hakedis,tamamlanma_tarihi')
        .gte('tamamlanma_tarihi', start).lt('tamamlanma_tarihi', end).order('id')
        .range(offset, offset + pageSize - 1)
      reportError('completedSales/danisman_satislarim', error)
      type Row = Omit<CompletedSale, 'danisman_id'>
      const rows = result(Array.isArray(data) ? data as Row[] : [], error, 'Tamamlanan işlemler yüklenemedi.')
      return rows.map(row => ({ ...row, danisman_id: ownAdvisor }))
    })
  }
  return tableRows<CompletedSale>(
    'satis_komisyonlari', 'id,danisman_id,islem_tipi,tutar,toplam_komisyon,danisman_hakedis,ofis_payi', query => {
      query.gte('tamamlanma_tarihi', start).lt('tamamlanma_tarihi', end)
    },
  )
}

export async function performance(range: DayRange, advisor?: string) {
  const start = istanbulMidnight(range.start)
  const end = istanbulMidnight(range.end)
  const [showings, customers, sales, presentations] = await Promise.all([
    tableRows<Pick<Showing, 'tarih' | 'sonuc' | 'portfoy_id' | 'danisman_id' | 'ilgi'>>(
      'gosterimler', 'id,tarih,sonuc,portfoy_id,danisman_id,ilgi', query => {
        query.gte('tarih', start).lt('tarih', end)
        if (advisor) query.eq('danisman_id', advisor)
      }),
    tableRows<Pick<Customer, 'danisman_id'>>('musteriler', 'id,danisman_id', query => {
      query.gte('created_at', start).lt('created_at', end)
      if (advisor) query.eq('danisman_id', advisor)
    }),
    completedSales(range, advisor),
    advisor ? [] : tableRows<{ danisman_id: string }>('kk_sunumlar', 'id,danisman_id', query => {
      query.gte('tarih', range.start).lt('tarih', range.end)
    }),
  ])
  return { showings, customers, sales, presentations }
}

export async function dashboardProperties(today: string) {
  const [properties, visits] = await Promise.all([
    tableRows<PropertyWithListing>('portfoyler', propertyColumns),
    tableRows<{ portfoy_id: string }>('gosterimler', 'id,portfoy_id', query => {
      query.gte('tarih', istanbulMidnight(shiftDay(today, -29))).lt('tarih', istanbulMidnight(shiftDay(today, 1)))
        .not('portfoy_id', 'is', null)
    }),
  ])
  const visited = new Set(visits.map(visit => visit.portfoy_id))
  return { properties, unvisited: properties.filter(property => property.durum === 'aktif' && !visited.has(property.id)) }
}

export async function officeProfiles() {
  return tableRows<Profile>('profiles', profileColumns)
}

export async function saveOfficeProfile(id: string, values: Pick<Profile, 'rol' | 'aktif'>) {
  const { data, error } = await supabase.from('profiles').update(values).eq('id', id).select('id').single()
  reportError('saveOfficeProfile', error)
  requiredRow(data, error, 'Kullanıcı ayarları kaydedilemedi.')
}

export async function checkBrokerAccess() {
  const { data, error } = await supabase.rpc('is_broker')
  reportError('checkBrokerAccess/is_broker', error)
  if (error || data !== true) throw new Error('Bu işlem yalnızca broker hesabıyla yapılabilir.')
}

export function advisorSaleExportRows() {
  return allPages(async offset => {
    const { data, error } = await advisorSalesQuery().order('id').range(offset, offset + pageSize - 1)
    reportError('advisorSaleExportRows', error)
    return result(Array.isArray(data) ? data as AdvisorSaleRow[] : [], error, 'İşlemler dışa aktarılamadı.')
  })
}

export const exportRecords = {
  expenses: () => tableRows<Expense>('giderler', '*'),
  recurringExpenses: () => tableRows<RecurringExpense>('gider_kalemleri', '*'),
  tasks: () => tableRows<Task>('gorevler', taskColumns),
  customers: () => tableRows<ExportRecords['customers'][number]>('musteriler', '*'),
  showings: () => tableRows<Showing>('gosterimler', showingColumns),
  properties: async () => {
    type Row = ExportRecords['properties'][number]
    const properties = await tableRows<Omit<Row, keyof PropertyOwner>>('portfoyler', propertyColumns + ',created_at')
    const rows: Row[] = []
    for (let offset = 0; offset < properties.length; offset += 8) {
      const batch = await Promise.all(properties.slice(offset, offset + 8).map(async row => {
        const { data, error } = await supabase.rpc('portfoy_mal_sahibi', { portfoy: row.id }).single<PropertyOwner>()
        reportError('exportRecords.properties/portfoy_mal_sahibi', error)
        return { ...row, ...requiredRow(data, error, 'Portföy mal sahibi bilgileri yüklenemedi.') }
      }))
      rows.push(...batch)
    }
    return rows
  },
  sales: () => tableRows<Sale>('satis_komisyonlari', saleColumns),
  corrections: () => tableRows<SaleCorrection>('satis_duzeltmeleri', correctionColumns),
  plots: () => tableRows<ExportRecords['plots'][number]>('kk_arsalar', '*'),
  contractors: () => tableRows<ExportRecords['contractors'][number]>('kk_muteahhitler', '*'),
  presentations: () => allPages(async offset => (await landDealPresentations(offset)).items),
}

export async function recentShowings() {
  const { data, error } = await supabase.from('gosterimler').select(showingColumns)
    .order('tarih', { ascending: false }).order('id').limit(20).returns<Showing[]>()
  reportError('recentShowings', error)
  return result(data ?? [], error, 'Son gösterimler yüklenemedi.')
}

const whatsAppContactColumns = 'ad_soyad,telefon,son_gosterilen_portfoy'

export async function getWhatsAppContact(id: string) {
  const { data, error } = await supabase.from('musteriler').select(whatsAppContactColumns)
    .eq('id', id).maybeSingle<WhatsAppContact>()
  reportError('getWhatsAppContact', error)
  return result(data, error, 'Müşteri iletişim bilgileri yüklenemedi.')
}

function dueCustomersQuery(columns: string, today: string, advisor?: string, head = false) {
  let query = supabase.from('musteriler').select(columns, { head, count: 'exact' })
    .eq('durum', 'aktif').lte('sonraki_takip', today)
  if (advisor) query = query.eq('danisman_id', advisor)
  return query
}

export async function dueCustomerCount(today: string, advisor?: string) {
  const { count, error } = await dueCustomersQuery('id', today, advisor, true)
  reportError('dueCustomerCount', error)
  return result(count, error, 'Aranacak müşteri sayısı yüklenemedi.')
}

export async function dueCustomers(today: string, advisor: string | undefined, offset: number) {
  const columns = 'id,butce_min,butce_max,sonraki_takip,danisman:profiles!musteriler_danisman_id_fkey(ad_soyad),' + whatsAppContactColumns
  const { data, error, count } = await dueCustomersQuery(columns, today, advisor)
    .order('sonraki_takip').order('id').range(offset, offset + pageSize - 1).returns<DueCustomer[]>()
  reportError('dueCustomers', error)
  const items = result(data ?? [], error, 'Aranacak müşteriler yüklenemedi.')
  return { items, next: count !== null && offset + items.length < count ? offset + items.length : null }
}

export async function updateFollowUp(id: string, previous: string, date: string | null) {
  const { data, error } = await supabase.from('musteriler').update({ sonraki_takip: date })
    .eq('id', id).eq('durum', 'aktif').eq('sonraki_takip', previous).select('id').maybeSingle()
  reportError('updateFollowUp', error)
  return result(Boolean(data), error, 'Takip tarihi güncellenemedi.')
}

const templateColumns = 'id,baslik,metin,sira,aktif'

export async function whatsappTemplates(offset: number, activeOnly = true) {
  const query = activeOnly
    ? supabase.rpc('aktif_whatsapp_sablonlari', {}, { count: 'exact' }).select(templateColumns)
    : supabase.from('whatsapp_sablonlari').select(templateColumns, { count: 'exact' })
  const { data, error, count } = await query.order('sira').order('id')
    .range(offset, offset + pageSize - 1)
  reportError('whatsappTemplates', error)
  const items = result((data ?? []) as WhatsAppTemplate[], error, 'WhatsApp şablonları yüklenemedi.')
  return { items, next: count !== null && offset + items.length < count ? offset + items.length : null }
}

export async function saveWhatsAppTemplate(values: Pick<WhatsAppTemplate, 'baslik' | 'metin' | 'sira' | 'aktif'>, id?: string) {
  const table = supabase.from('whatsapp_sablonlari')
  const query = id ? table.update(values).eq('id', id) : table.insert(values)
  const { data, error } = await query.select('id').single()
  reportError('saveWhatsAppTemplate', error)
  return requiredRow(data, error, 'WhatsApp şablonu kaydedilemedi.')
}

export async function setWhatsAppTemplateActive(id: string, active: boolean) {
  const { data, error } = await supabase.from('whatsapp_sablonlari').update({ aktif: active })
    .eq('id', id).select('id').single()
  reportError('setWhatsAppTemplateActive', error)
  return requiredRow(data, error, 'WhatsApp şablonunun durumu güncellenemedi.')
}

export async function deleteWhatsAppTemplate(id: string) {
  const { data, error } = await supabase.from('whatsapp_sablonlari').delete().eq('id', id).select('id').single()
  reportError('deleteWhatsAppTemplate', error)
  return requiredRow(data, error, 'WhatsApp şablonu silinemedi.')
}

interface TaskFilters {
  advisor?: string
  start?: string
  end?: string
  completed?: boolean
}

export async function getTask(id: string) {
  const { data, error } = await supabase.from('gorevler').select(taskColumns).eq('id', id).single<Task>()
  reportError('getTask', error)
  return requiredRow(data, error, 'Görev bulunamadı veya erişim izniniz yok.')
}

export async function taskSectionCounts(today: string, advisor?: string) {
  const query = () => {
    const base = supabase.from('gorevler').select('id', { count: 'exact', head: true })
    return advisor ? base.eq('danisman_id', advisor) : base
  }
  const [overdue, current] = await Promise.all([
    query().lt('tarih', today).eq('tamamlandi', false), query().eq('tarih', today),
  ])
  return {
    overdue: result(overdue.count ?? 0, overdue.error, 'Geciken görev sayısı yüklenemedi.'),
    today: result(current.count ?? 0, current.error, 'Bugünkü görev sayısı yüklenemedi.'),
  }
}

export async function tasks(filters: TaskFilters, offset: number): Promise<Page<Task>> {
  let query = supabase.from('gorevler').select(taskColumns)
  if (filters.advisor) query = query.eq('danisman_id', filters.advisor)
  if (filters.start) query = query.gte('tarih', filters.start)
  if (filters.end) query = query.lt('tarih', filters.end)
  if (filters.completed !== undefined) query = query.eq('tamamlandi', filters.completed)
  const { data, error } = await query.order('tarih').order('saat', { nullsFirst: false }).order('id')
    .range(offset, offset + pageSize - 1).returns<Task[]>()
  reportError('tasks', error)
  const items = result(data ?? [], error, 'Görevler yüklenemedi.')
  return { items, next: items.length === pageSize ? offset + pageSize : null }
}

const taskCalendarFiles = supabase.storage.from('takvim')

export async function publishTaskCalendar(userId: string, taskId: string, ics: string) {
  const path = `${userId}/${taskId}.ics`
  const message = 'Takvim dosyası hazırlanamadı. Tekrar deneyebilir veya Google Takvim’i kullanabilirsiniz.'
  const contentType = 'text/calendar; charset=utf-8'
  // Multipart yüklemede Storage, MIME izin listesini dosyanın temel türüne göre denetler.
  const file = new Blob([ics], { type: contentType })
  const { error: uploadError } = await taskCalendarFiles.upload(path, file, { upsert: true, contentType, cacheControl: '0' })
  reportError('publishTaskCalendar/upload', uploadError)
  if (uploadError) throw new Error(message)

  const { data, error } = await taskCalendarFiles.createSignedUrl(path, 600)
  reportError('publishTaskCalendar/createSignedUrl', error)
  if (error || !data) throw new Error(message)
  return data.signedUrl
}

export function taskCalendar(start: string, end: string, advisor?: string) {
  return allPages(async offset => {
    let query = supabase.from('gorevler').select('id,tarih,tamamlandi,danisman_id').gte('tarih', start).lt('tarih', end)
    if (advisor) query = query.eq('danisman_id', advisor)
    const { data, error } = await query.order('id').range(offset, offset + pageSize - 1)
      .returns<Pick<Task, 'tarih' | 'tamamlandi'>[]>()
    reportError('taskCalendar', error)
    return result(data ?? [], error, 'Görev takvimi yüklenemedi.')
  })
}

export async function tasksTodayAndTomorrow(today: string, advisor?: string) {
  const { data, error } = await supabase.rpc('gorevler_bugun_yarin', { bugun: today, danisman: advisor })
    .select(taskColumns).order('tarih').order('saat', { nullsFirst: false }).order('id')
  reportError('tasksTodayAndTomorrow', error)
  const rows = result((data ?? []) as Task[], error, 'Görevler yüklenemedi.')
  function firstPage(items: Task[]): Page<Task> {
    return { items: items.slice(0, pageSize), next: items.length > pageSize ? pageSize : null }
  }
  return {
    today: firstPage(rows.filter(task => task.tarih === today)),
    tomorrow: firstPage(rows.filter(task => task.tarih > today)),
  }
}

export async function openTaskCounts(today: string) {
  const { data, error } = await supabase.rpc('acik_gorev_sayilari', { bugun: today })
    .single<{ vadesi_gelen: number; yarin: number }>()
  reportError('openTaskCounts', error)
  return requiredRow(data, error, 'Açık görev sayısı yüklenemedi.')
}

export async function taskOptions(advisor?: string) {
  const [customers, properties] = await Promise.all([
    tableRows<Pick<Customer, 'id' | 'ad_soyad'>>('musteriler', 'id,ad_soyad,danisman_id', query => {
      if (advisor) query.eq('danisman_id', advisor)
    }),
    tableRows<Pick<Property, 'id' | 'portfoy_no' | 'baslik'>>('portfoyler', 'id,portfoy_no,baslik'),
  ])
  return {
    customers: customers.sort((a, b) => a.ad_soyad.localeCompare(b.ad_soyad, 'tr')),
    properties: properties.sort((a, b) => a.portfoy_no.localeCompare(b.portfoy_no, 'tr', { numeric: true })),
  }
}

export async function saveTask(values: TaskInput & { tarih: string }, id?: string) {
  const table = supabase.from('gorevler')
  const { data, error } = await (id ? table.update(values).eq('id', id) : table.insert(values)).select('id').single()
  reportError('saveTask', error)
  if (error?.message === 'Müşteri görevin danışmanına ait olmalıdır.') throw new Error(error.message)
  requiredRow(data, error, 'Görev kaydedilemedi. Lütfen tekrar deneyin.')
}

export async function updateTask(id: string, values: Partial<Pick<Task, 'tamamlandi' | 'tarih'>>) {
  const { data, error } = await supabase.from('gorevler').update(values).eq('id', id).select('id').single()
  reportError('updateTask', error)
  requiredRow(data, error, 'Görev güncellenemedi. Lütfen tekrar deneyin.')
}

export async function deleteTask(id: string) {
  const { data, error } = await supabase.from('gorevler').delete().eq('id', id).select('id').single()
  reportError('deleteTask', error)
  requiredRow(data, error, 'Görev silinemedi. Lütfen tekrar deneyin.')
}

export async function systemErrors() {
  const { data, error } = await supabase.from('hata_kayitlari')
    .select('id,created_at,sayfa,mesaj,ayrinti,surum,tarayici,kullanici_id')
    .order('created_at', { ascending: false }).order('id').limit(200).returns<SystemError[]>()
  reportError('systemErrors', error)
  return result(data ?? [], error, 'Sistem hataları yüklenemedi.')
}

export async function recentSystemErrorCount() {
  const since = new Date(Date.now() - 7 * 86_400_000).toISOString()
  const { count, error } = await supabase.from('hata_kayitlari').select('id', { count: 'exact', head: true })
    .gte('created_at', since)
  reportError('recentSystemErrorCount', error)
  return result(count ?? 0, error, 'Sistem hatası sayısı yüklenemedi.')
}

export async function clearSystemErrors() {
  const { error } = await supabase.from('hata_kayitlari').delete().not('id', 'is', null)
  reportError('clearSystemErrors', error)
  result(null, error, 'Sistem hataları temizlenemedi.')
}

export async function prepareExpenses(month: string) {
  const { error } = await supabase.rpc('ay_giderlerini_hazirla', { p_ay: month })
  reportError('prepareExpenses', error)
  result(undefined, error, 'Ayın giderleri hazırlanamadı.')
}

export async function officeExpenseRecords(range: DayRange) {
  const [expenses, income] = await Promise.all([
    tableRows<Expense & { gider_kalemleri: Pick<RecurringExpense, 'aktif' | 'bitis_ayi'> | null }>(
      'giderler', '*,gider_kalemleri(aktif,bitis_ayi)', query => {
        query.gte('ay', range.start).lt('ay', range.end)
      }),
    tableRows<OfficeIncome>('satis_komisyonlari', 'id,durum,ofis_payi,tamamlanma_tarihi', query => {
      query.eq('durum', 'tamamlandi').gte('tamamlanma_tarihi', istanbulMidnight(range.start))
        .lt('tamamlanma_tarihi', istanbulMidnight(range.end))
    }),
  ])
  expenses.sort((a, b) => a.tarih.localeCompare(b.tarih) || a.id.localeCompare(b.id))
  return { expenses, income }
}

export async function saveExpense(id: string | null, values: ExpenseInput, recurring: RecurringExpenseInput | null, applyFuture: boolean) {
  const { error } = await supabase.rpc('gider_kaydet', {
    p_gider: id, p_degerler: values, p_kalem: recurring, p_ileri: applyFuture,
  })
  reportError('saveExpense', error)
  result(undefined, error, 'Gider kaydedilemedi. Bilgileri kontrol edip tekrar deneyin.')
}

export async function stopRecurringExpense(id: string, month: string) {
  const { error } = await supabase.rpc('gider_kalemini_guncelle', {
    p_kalem: id, p_degerler: { bitis_ayi: month }, p_bu_aydan: month,
  })
  reportError('stopRecurringExpense', error)
  result(undefined, error, 'Düzenli ödeme durdurulamadı.')
}

export async function setExpensePaid(id: string, paid: boolean) {
  const { data, error } = await supabase.from('giderler').update({
    odendi: paid, odeme_tarihi: paid ? day() : null,
  }).eq('id', id).select('id').single()
  reportError('setExpensePaid', error)
  requiredRow(data, error, 'Ödeme durumu güncellenemedi.')
}

export async function dueCollectionCount() {
  const { count, error } = await supabase.from('satis_komisyonlari').select('id', { count: 'exact', head: true })
    .eq('durum', 'onaylandi').lte('beklenen_tarih', day())
  reportError('dueCollectionCount', error)
  return requiredRow(count, error, 'Tahsilat bekleyen işlem sayısı yüklenemedi.')
}

export async function collectSale(id: string, values: Partial<Record<SaleFinancialField, number>>, date: string) {
  const { error } = await supabase.rpc('satis_tahsil_et', { p_satis: id, p_degerler: values, p_tahsil_tarihi: date })
  reportError('satis_tahsil_et', error)
  result(null, error, 'Tahsilat kaydedilemedi. İşlemin durumunu ve tahsil tarihini kontrol edin.')
}

export async function postponeSale(id: string, date: string, note: string | null) {
  const { error } = await supabase.rpc('satis_ertele', { p_satis: id, p_yeni_tarih: date, p_not: note })
  reportError('satis_ertele', error)
  result(null, error, 'İşlem ertelenemedi. Beklenen tarihten ileri bir tarih seçin.')
}

export async function cancelSale(id: string, reason: string) {
  const { error } = await supabase.rpc('satis_iptal', { p_satis: id, p_gerekce: reason })
  reportError('satis_iptal', error)
  result(null, error, 'İşlem iptal edilemedi. Durumu ve gerekçeyi kontrol edin.')
}

export async function prepareCollectionTasks() {
  const { error } = await supabase.rpc('tahsilat_gorevlerini_hazirla')
  reportError('tahsilat_gorevlerini_hazirla', error)
  result(null, error, 'Tahsilat görevleri hazırlanamadı.')
}

export function expectedDeals(start: string, end: string, advisors: string[]) {
  return allPages(async offset => {
    const query = supabase.rpc('ofis_beklenen_islemler', { p_bas: start, p_bit: end })
      .select('id,beklenen_tarih,islem_tipi,portfoy_no,danisman_adi,danisman_id')
    if (advisors.length) query.in('danisman_id', advisors)
    const { data, error } = await query.order('beklenen_tarih').order('id')
      .range(offset, offset + pageSize - 1)
    reportError('ofis_beklenen_islemler', error)
    return result(Array.isArray(data) ? data as ExpectedDeal[] : [], error, 'Beklenen işlemler yüklenemedi.')
  })
}

export async function saleProperty(id: string) {
  const { data, error } = await supabase.from('portfoyler').select(propertyColumns).eq('id', id).single<PropertyWithListing>()
  reportError('saleProperty', error)
  return requiredRow(data, error, 'Portföy yüklenemedi.')
}

export async function showingReport(start: string, end: string, advisor?: string) {
  const from = istanbulMidnight(start)
  const until = istanbulMidnight(end)
  const [counts, homes] = await Promise.all([
    allPages(async offset => {
      const { data, error } = await supabase.rpc('gosterim_raporu', { p_bas: from, p_bit: until })
        .select('gun,danisman_id,danisman_adi,ev_sayisi,ziyaret_sayisi')
        .order('danisman_adi').order('danisman_id').order('gun').range(offset, offset + pageSize - 1)
      reportError('showingReport/gosterim_raporu', error)
      if (error || !data) throw new Error('Gösterim sayıları yüklenemedi.')
      return data as ReportCount[]
    }),
    allPages(async offset => {
      const query = officeShowingsQuery({ start: from, end: until })
        .select('id,tarih,musteri_id,musteri_adi,danisman_id,danisman_adi,portfoy_baslik,portfoy_no,portfoy_fiyat,disaridan_adres,kapak_yolu,ilgi,sonuc')
      if (advisor) query.eq('danisman_id', advisor)
      const { data, error } = await query.order('tarih').order('id').range(offset, offset + pageSize - 1)
      reportError('showingReport/ofis_gosterimleri', error)
      if (error || !data) throw new Error('Gösterim detayları yüklenemedi.')
      return data as ReportHome[]
    }),
  ])
  return { counts, homes }
}
