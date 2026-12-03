import { createClient, type Session } from '@supabase/supabase-js'
import type { Customer, Filters, Profile, Property, PropertyOwner, Showing, ShowingInput } from '../types'
import { day, phoneDigits, requiredPhone, searchable } from './format'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const configured = Boolean(url && key)
const supabase = createClient(url || 'https://example.invalid', key || 'unconfigured')
export const pageSize = 50
const propertyColumns = 'id,portfoy_no,baslik,kategori,islem_tipi,mahalle,adres,ada_parsel,fiyat,m2,oda_sayisi,ilan_linki,sorumlu_id,durum,notlar'
const showingColumns = '*,musteri:musteriler(id,ad_soyad),portfoy:portfoyler(id,baslik,portfoy_no),danisman:profiles!gosterimler_danisman_id_fkey(ad_soyad)'

function result<T>(data: T, error: { code?: string } | null, message = 'İşlem tamamlanamadı. Lütfen tekrar deneyin.'): T {
  if (error) throw new Error(message)
  return data
}

function requiredRow<T>(data: T | null, error: { code?: string } | null, message: string): T {
  if (error || data === null) throw new Error(message)
  return data
}

export function watchSession(callback: (session: Session | null, event: string) => void) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(session, event))
  return () => data.subscription.unsubscribe()
}

export async function signIn(email: string, password: string) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  result(null, error, 'Giriş yapılamadı. E-posta adresinizi ve şifrenizi kontrol edin.')
}

export async function signOut() {
  const { error } = await supabase.auth.signOut()
  result(null, error, 'Oturum kapatılamadı. Lütfen tekrar deneyin.')
}

export async function resetPassword(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin })
  result(null, error, 'Şifre yenileme e-postası gönderilemedi. Lütfen tekrar deneyin.')
}

export async function changePassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  result(null, error, 'Şifre değiştirilemedi. En az 8 karakterli yeni bir şifre deneyin.')
}

export async function getProfile(id: string) {
  const { data, error } = await supabase.from('profiles').select('id,ad_soyad,email,rol,aktif').eq('id', id).single<Profile>()
  return result(data, error, 'Hesap bilgileri yüklenemedi.')
}

export async function advisors() {
  const { data, error } = await supabase.rpc('ofis_danismanlari')
  if (error || !Array.isArray(data)) throw new Error('Danışmanlar yüklenemedi.')
  return data as Pick<Profile, 'id' | 'ad_soyad'>[]
}

interface Page<T> {
  items: T[]
  next: number | null
}

async function searchPage<T>(offset: number, term: string, fields: (row: T) => (string | null)[], fetch: (from: number) => Promise<T[]>): Promise<Page<T>> {
  const items: T[] = []
  const needle = searchable(term)
  for (let from = offset; ; from += pageSize) {
    const rows = await fetch(from)
    for (const [index, row] of rows.entries()) {
      if (fields(row).some(value => searchable(value ?? '').includes(needle))) items.push(row)
      if (items.length === pageSize) {
        return { items, next: index + 1 < rows.length || rows.length === pageSize ? from + index + 1 : null }
      }
    }
    if (rows.length < pageSize) return { items, next: null }
  }
}

export function properties(filters: Filters, offset: number) {
  return searchPage<Property>(offset, filters.search ?? '', row => [row.portfoy_no, row.baslik, row.mahalle], async from => {
    let query = supabase.from('portfoyler').select(propertyColumns)
    if (filters.category) query = query.eq('kategori', filters.category)
    if (filters.operation) query = query.eq('islem_tipi', filters.operation)
    if (filters.status) query = query.eq('durum', filters.status)
    if (filters.advisor) query = query.eq('sorumlu_id', filters.advisor)
    const { data, error } = await query.order('created_at', { ascending: false }).order('id').range(from, from + pageSize - 1).returns<Property[]>()
    return result(data ?? [], error, 'Portföyler yüklenemedi.')
  })
}

export function customers(filters: Filters, offset: number) {
  const search = filters.search?.trim() ?? ''
  const term = /^[+\d\s()-]+$/.test(search) ? phoneDigits(search) : search
  return searchPage<Customer>(offset, term, row => [row.ad_soyad, row.telefon], async from => {
    let query = supabase.from('musteriler').select('*')
    if (filters.status) query = query.eq('durum', filters.status)
    if (filters.interest) query = query.eq('sicaklik', filters.interest)
    if (filters.advisor) query = query.eq('danisman_id', filters.advisor)
    if (filters.overdue) query = query.lte('sonraki_takip', day(filters.overdue === 'today' ? 0 : -1))
    const { data, error } = await query.order(filters.overdue ? 'sonraki_takip' : 'created_at', { ascending: Boolean(filters.overdue) })
      .order('id').range(from, from + pageSize - 1).returns<Customer[]>()
    return result(data ?? [], error, 'Müşteriler yüklenemedi.')
  })
}

export async function getProperty(id: string) {
  const [property, owner] = await Promise.all([
    supabase.from('portfoyler').select(propertyColumns).eq('id', id).single<Property>(),
    supabase.rpc('portfoy_mal_sahibi', { portfoy: id }).maybeSingle<PropertyOwner>(),
  ])
  return {
    property: requiredRow(property.data, property.error, 'Portföy bulunamadı veya erişim izniniz yok.'),
    owner: result(owner.data, owner.error),
  }
}

export async function getCustomer(id: string) {
  const { data, error } = await supabase.from('musteriler').select('*').eq('id', id).single<Customer>()
  return result(data, error, 'Müşteri bulunamadı veya erişim izniniz yok.')
}

export async function saveProperty(values: Partial<Property> & PropertyOwner, id?: string) {
  const table = supabase.from('portfoyler')
  const query = id ? table.update(values).eq('id', id) : table.insert(values)
  const { data, error } = await query.select('id').single<{ id: string }>()
  return requiredRow(data, error, 'Portföy kaydedilemedi. Bilgileri ve erişim izninizi kontrol edin.')
}

export async function saveCustomer(values: Partial<Customer> & Pick<Customer, 'ad_soyad' | 'telefon'>, id?: string, previousPhone?: string) {
  const telefon = requiredPhone(values.telefon)
  async function checkOwner() {
    const { data, error } = await supabase.rpc('musteri_telefon_kontrol', { tel: telefon })
    const name = result(data, error, 'Telefon numarası kontrol edilemedi.')
    if (name) throw new Error('Bu numara ' + name + ' adına kayıtlı.')
  }
  if (telefon !== previousPhone) await checkOwner()
  const table = supabase.from('musteriler')
  const query = id ? table.update({ ...values, telefon }).eq('id', id) : table.insert({ ...values, telefon })
  const { data, error } = await query.select('id').single<{ id: string }>()
  if (error?.code === '23505') {
    await checkOwner()
    throw new Error('Bu telefon numarası zaten kayıtlı.')
  }
  return requiredRow(data, error, 'Müşteri kaydedilemedi. Bilgileri ve erişim izninizi kontrol edin.')
}

export async function showings(filters: { customer?: string; property?: string; todayFor?: string }, offset: number): Promise<Page<Showing> & { count: number | null }> {
  let query = supabase.from('gosterimler').select(showingColumns, { count: 'exact' })
  if (filters.customer) query = query.eq('musteri_id', filters.customer)
  if (filters.property) query = query.eq('portfoy_id', filters.property)
  if (filters.todayFor) {
    query = query.eq('danisman_id', filters.todayFor)
      .gte('tarih', day() + 'T00:00:00+03:00').lt('tarih', day(1) + 'T00:00:00+03:00')
  }
  const { data, error, count } = await query.order('tarih', { ascending: false }).order('id').range(offset, offset + pageSize - 1).returns<Showing[]>()
  const items = result(data ?? [], error, 'Gösterimler yüklenemedi.')
  return { items, count, next: count !== null && offset + items.length < count ? offset + items.length : null }
}

export async function getShowing(id: string) {
  const { data, error } = await supabase.from('gosterimler').select(showingColumns).eq('id', id).single<Showing>()
  return result(data, error, 'Gösterim bulunamadı veya erişim izniniz yok.')
}

export async function saveShowing(values: ShowingInput, id?: string) {
  const table = supabase.from('gosterimler')
  const query = id ? table.update(values).eq('id', id) : table.insert(values)
  const { error } = await query.select('id').single()
  result(null, error, 'Gösterim kaydedilemedi. Müşteriyi ve portföyü kontrol edin.')
}

export async function deleteRecord(table: 'portfoyler' | 'musteriler' | 'gosterimler', id: string) {
  const { error } = await supabase.from(table).delete().eq('id', id).select('id').single()
  result(null, error, 'Kayıt silinemedi.')
}
