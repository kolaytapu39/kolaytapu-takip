export type Role = 'broker' | 'danisman'
export type Category = 'konut' | 'ticari' | 'arsa' | 'tarla'
export type PropertyStatus = 'aktif' | 'opsiyonlu' | 'satildi' | 'kiralandi' | 'pasif'
export type CustomerStatus = 'aktif' | 'kazanildi' | 'kaybedildi'
export type Interest = 'sicak' | 'ilik' | 'soguk'
export type Outcome = 'dusunuyor' | 'begendi' | 'begenmedi' | 'tekrar_gezecek' | 'teklif_verdi'

export interface Profile {
  id: string
  ad_soyad: string
  email: string
  rol: Role
  aktif: boolean
}

export interface Property {
  id: string
  portfoy_no: string
  baslik: string
  kategori: Category
  islem_tipi: 'satilik' | 'kiralik'
  mahalle: string | null
  adres: string | null
  ada_parsel: string | null
  fiyat: number | null
  m2: number | null
  oda_sayisi: string | null
  ilan_linki: string | null
  sorumlu_id: string | null
  durum: PropertyStatus
  notlar: string | null
}

export interface PropertyWithListing extends Property {
  sahibinden_ilanlar: Pick<SahibindenListing, 'kapak_yolu' | 'danisman_adi'> | null
}

export interface PropertyOwner {
  mal_sahibi_ad: string | null
  mal_sahibi_tel: string | null
}

export interface Customer {
  id: string
  ad_soyad: string
  telefon: string
  kaynak: string | null
  aradigi: Category | null
  islem_tipi: 'satin_alma' | 'kiralama' | null
  butce_min: number | null
  butce_max: number | null
  bolge_tercihi: string | null
  oda_tercihi: string | null
  sicaklik: Interest | null
  durum: CustomerStatus
  sonraki_takip: string | null
  danisman_id: string
  notlar: string | null
}

export interface OfficeCustomer extends Pick<Customer,
  'id' | 'ad_soyad' | 'aradigi' | 'islem_tipi' | 'butce_min' | 'butce_max' |
  'bolge_tercihi' | 'oda_tercihi' | 'sicaklik' | 'durum' | 'danisman_id'
> {
  danisman_adi: string
  benim: boolean
  created_at: string
}

export interface ShowingInput {
  tarih: string
  portfoy_id: string | null
  disaridan_adres: string | null
  musteri_id: string
  ilgi: number
  musteri_yorumu: string | null
  sonuc: Outcome
  teklif_tutari: number | null
  takip_tarihi: string | null
  notlar: string | null
}

export interface Showing extends ShowingInput {
  id: string
  danisman_id: string
  musteri: Pick<Customer, 'id' | 'ad_soyad'> | null
  portfoy: Pick<Property, 'id' | 'baslik' | 'portfoy_no'> | null
  danisman: Pick<Profile, 'ad_soyad'> | null
}

export interface Filters {
  search?: string
  category?: string
  operation?: string
  status?: string
  advisor?: string
  interest?: string
  overdue?: string
}

export interface SahibindenImportRow {
  kaynak_kodu: string
  baslik: string
  fiyat: number | null
  para_birimi: string | null
  fiyat_metin: string | null
  kategori: string | null
  emlak_turu: string | null
  islem_turu: string | null
  alt_tur: string | null
  adres: string | null
  enlem: number | null
  boylam: number | null
  oda_sayisi: string | null
  m2_brut: number | null
  m2_net: number | null
  kapak_yolu?: string | null
  kapak_kaynak_adi?: string | null
  gorsel_sayisi: number
}

export interface SahibindenListing extends Omit<SahibindenImportRow, 'kapak_yolu' | 'kapak_kaynak_adi'> {
  id: string
  ilan_no: string | null
  kapak_yolu: string | null
  kapak_kaynak_adi: string | null
  danisman_adi: string | null
  aktif: boolean
}

export interface SahibindenImportResult {
  yeni: number
  guncellenen: number
  pasife_alinan: number
  danismansiz: Pick<SahibindenListing, 'id' | 'baslik'>[]
}
