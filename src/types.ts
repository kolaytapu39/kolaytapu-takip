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
  varsayilan_danisman_payi_yuzde?: number | null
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

export type ShowingPropertySort = 'price-asc' | 'price-desc' | 'newest'

export type ShowingProperty = Pick<Property, 'id' | 'portfoy_no' | 'baslik' | 'fiyat' | 'sorumlu_id' | 'durum'> & {
  kapak_yolu: string | null
  ilan_danisman_adi: string | null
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

export type ShowingHomeInput = Pick<ShowingInput, 'portfoy_id' | 'disaridan_adres' | 'ilgi' | 'sonuc' | 'teklif_tutari'>

export interface Showing extends ShowingInput {
  ziyaret_id?: string | null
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

export interface LandDealRecord {
  id: string
  danisman_id: string
  danisman_adi: string
  benim: boolean
  created_at: string
  updated_at: string
  created_by: string | null
  kaynak: string | null
  talepler: string | null
}

export interface LandDealPlot extends LandDealRecord {
  mahalle: string
  ada: string | null
  parsel: string | null
  arsa_m2: number | null
  imar_durumu: string | null
  kat_adedi: number | null
  emsal: number | null
  taks: number | null
  taban_oturumu_m2: number | null
  normal_kat_m2: number | null
  toplam_insaat_m2: number | null
  islem_turu: 'kat_karsiligi' | 'satilik'
  fiyat: number | null
  talep_metni: string | null
  sahip_ad: string
  durum: 'aktif' | 'gorusmede' | 'anlasildi' | 'pasif'
}

export interface LandDealContractor extends LandDealRecord {
  ad_soyad: string
  firma: string | null
  aranan_bolgeler: string | null
  min_m2: number | null
  max_m2: number | null
  max_sahibe_oran: number | null
  tercih_kat_adedi: string | null
  durum: 'aktif' | 'pasif'
}

export interface LandDealRecords {
  arsalar: LandDealPlot
  muteahhitler: LandDealContractor
}

export type LandDealKind = keyof LandDealRecords
export type LandDealPrivate = { telefon: string | null; notlar: string | null }
export type LandDealInput<K extends LandDealKind> = Omit<LandDealRecords[K], keyof LandDealRecord>
  & Pick<LandDealRecord, 'kaynak' | 'talepler' | 'danisman_id'> & { notlar: string | null }

export interface LandDealPresentationInput {
  arsa_id: string
  muteahhit_id: string
  tarih: string
  sonuc: 'sunuldu' | 'ilgilendi' | 'teklif_verdi' | 'reddetti' | 'anlasildi'
  teklif_oran: number | null
  notlar: string | null
}

export interface LandDealPresentation extends LandDealPresentationInput, Pick<LandDealPlot, 'islem_turu' | 'fiyat' | 'talep_metni'> {
  id: string
  danisman_id: string
  danisman_adi: string
  created_at: string
  updated_at: string
  created_by: string | null
  mahalle: string
  ada: string | null
  parsel: string | null
  muteahhit_adi: string
  firma: string | null
}

export interface OfficeShowingRow extends ShowingInput {
  id: string
  musteri_adi: string
  danisman_id: string
  danisman_adi: string
  portfoy_no: string | null
  portfoy_baslik: string | null
  portfoy_mahalle: string | null
  kapak_yolu: string | null
  benim: boolean
}

export interface OfficeShowing extends Showing {
  benim: boolean
  portfoy: (NonNullable<Showing['portfoy']> & { mahalle: string | null; kapak_yolu: string | null }) | null
}

export type CalendarPresentation = Pick<LandDealPresentation,
  'id' | 'mahalle' | 'ada' | 'parsel' | 'muteahhit_adi' | 'danisman_adi' | 'sonuc'>

export interface CalendarDayCount {
  count: number
  advisors: { id: string; name: string }[]
}

export type SaleStatus = 'onay_bekliyor' | 'onaylandi' | 'tamamlandi' | 'iptal'

export interface SaleInput {
  portfoy_id: string
  musteri_id: string
  danisman_id: string
  islem_tipi: 'satis' | 'kiralama'
  tutar: number
  alici_komisyon: number
  satici_komisyon: number
  danisman_payi_yuzde: number
  beklenen_tarih: string | null
  kapora_tarihi: string | null
  tapu_tarihi: string | null
  durum: SaleStatus
  notlar: string | null
}

export type SaleFinancialField = 'tutar' | 'alici_komisyon' | 'satici_komisyon' | 'danisman_payi_yuzde'
export type SaleApprovalValues = Pick<SaleInput, SaleFinancialField | 'beklenen_tarih' | 'tapu_tarihi' | 'notlar'>

export interface SaleCorrection {
  id: string
  satis_id: string
  created_at: string
  duzelten_id: string | null
  alan: SaleFinancialField
  eski_deger: number
  yeni_deger: number
  gerekce: string
}

export interface EarningsMonth {
  toplam_komisyon: number | null
  ofis_payi: number | null
  danisman_hakedis: number
  satis_hakedis: number
  kiralama_hakedis: number
  ay: string
  satis_adedi: number
}

export interface SaleCommissions {
  toplam_komisyon: number
  danisman_hakedis: number
  ofis_payi: number
}

export interface Sale extends SaleInput, SaleCommissions {
  id: string
  created_at: string
  tahsil_tarihi: string | null
  tamamlanma_tarihi: string | null
  portfoy: PropertyWithListing | null
  musteri: Pick<Customer, 'id' | 'ad_soyad'> | null
}

export type AdvisorSaleRow = Pick<Sale, 'id' | 'portfoy_id' | 'islem_tipi' | 'tutar' | 'durum' |
  'beklenen_tarih' | 'tahsil_tarihi' | 'kapora_tarihi' | 'tapu_tarihi' | 'tamamlanma_tarihi' | 'created_at' | 'notlar'> & {
  portfoy_baslik: string
  kapak_yolu: string | null
  musteri_id: string | null
  musteri_adi: string | null
  danisman_hakedis: number | null
  duzeltildi: boolean
}

export type AdvisorSale = AdvisorSaleRow & {
  portfoy: PropertyWithListing | null
  musteri: Sale['musteri']
}

export type VisibleSale = Sale | AdvisorSale

export type VisibleSaleCorrection = Pick<SaleCorrection, 'id' | 'created_at' | 'eski_deger' | 'yeni_deger' | 'gerekce'> & {
  alan: SaleFinancialField | 'danisman_hakedis'
}

export interface DayRange {
  start: string
  end: string
}

export type ExportCell = string | number | null
export interface ExportSheet {
  name: string
  file: string
  headers: string[]
  rows: ExportCell[][]
}

export interface ExportRecords {
  expenses: Expense[]
  recurringExpenses: RecurringExpense[]
  tasks: Task[]
  customers: (Customer & { created_at: string })[]
  showings: Showing[]
  properties: (PropertyWithListing & PropertyOwner & { created_at: string })[]
  sales: Sale[]
  corrections: SaleCorrection[]
  plots: (LandDealPlot & { sahip_tel: string | null; notlar: string | null })[]
  contractors: (LandDealContractor & LandDealPrivate)[]
  presentations: LandDealPresentation[]
}

export interface WhatsAppTemplate {
  id: string
  baslik: string
  metin: string
  sira: number
  aktif: boolean
}

export type WhatsAppContact = Pick<Customer, 'ad_soyad' | 'telefon'> & {
  son_gosterilen_portfoy: string | null
}

export type DueCustomer = WhatsAppContact & Pick<Customer, 'id' | 'butce_min' | 'butce_max'> & {
  sonraki_takip: string
  danisman: Pick<Profile, 'ad_soyad'> | null
}

export interface ExpectedDeal {
  id: string
  beklenen_tarih: string
  islem_tipi: SaleInput['islem_tipi']
  portfoy_no: string
  danisman_adi: string
  danisman_id: string
}

export interface ExpectedEarningsMonth {
  ay: string
  beklenen: number
  beklenen_ofis_payi: number | null
  beklenen_adet: number
}

export interface Task {
  tahsilat_satis_id?: string | null
  id: string
  danisman_id: string
  olusturan_id: string | null
  baslik: string
  notlar: string | null
  tarih: string
  saat: string | null
  hatirlat_dk: 0 | 5 | 15 | 30 | 60 | 120 | 1440
  hatirlatma_aktif: boolean
  oncelik: 'normal' | 'yuksek'
  tamamlandi: boolean
  tamamlanma_zamani: string | null
  musteri_id: string | null
  portfoy_id: string | null
  hatirlatma_gonderildi: string | null
  created_at: string
  updated_at: string
  gorev_atayan_adi: string | null
  danisman: Pick<Profile, 'ad_soyad'> | null
  musteri: Pick<Customer, 'ad_soyad'> | null
  portfoy: Pick<Property, 'baslik' | 'portfoy_no'> | null
}

export type TaskInput = Pick<Task, 'baslik'> & Partial<Pick<Task,
  'danisman_id' | 'notlar' | 'tarih' | 'saat' | 'hatirlat_dk' | 'hatirlatma_aktif' | 'oncelik' | 'musteri_id' | 'portfoy_id'>>

export type SystemError = {
  id: string
  created_at: string
  kullanici_id: string
  sayfa: string
  mesaj: string
  ayrinti: string | null
  surum: string | null
  tarayici: string | null
}

export type ExpenseCategory = 'kira' | 'ilan_platformu' | 'faturalar' | 'personel' |
  'reklam_tabela' | 'vergi_muhasebe' | 'arac_ulasim' | 'diger'

export interface ExpenseInput {
  ad: string
  kategori: ExpenseCategory
  tutar: number
  tarih: string
  notlar: string | null
}

export interface Expense extends ExpenseInput {
  id: string
  ay: string
  tahmini: boolean
  odendi: boolean
  odeme_tarihi: string | null
  kalem_id: string | null
}

export interface RecurringExpenseInput {
  degisken_tutar: boolean
  odeme_gunu: number
  bitis_ayi: string | null
}

export interface RecurringExpense extends RecurringExpenseInput, Omit<ExpenseInput, 'tarih'> {
  id: string
  baslangic_ayi: string
  aktif: boolean
}

export type OfficeIncome = Pick<Sale, 'ofis_payi' | 'tamamlanma_tarihi'>

export type ReportHome = Pick<OfficeShowingRow, 'id' | 'tarih' | 'musteri_id' | 'musteri_adi' |
  'danisman_id' | 'danisman_adi' | 'portfoy_baslik' | 'portfoy_no' | 'disaridan_adres' |
  'kapak_yolu' | 'ilgi' | 'sonuc'> & { portfoy_fiyat: number | null }

export interface ReportCount {
  gun: string | null
  danisman_id: string
  danisman_adi: string
  ev_sayisi: number
  ziyaret_sayisi: number
}
