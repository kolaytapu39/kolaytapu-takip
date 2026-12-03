import { BlobReader, BlobWriter, TextWriter, ZipReader, type FileEntry } from '@zip.js/zip.js'
import { existingSahibindenCovers, importSahibindenListings, uploadSahibindenCover } from './api'
import type { SahibindenImportRow } from '../types'

const text = (value: unknown) => typeof value === 'string' ? value.trim() || null : null
const record = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value)
  ? value as Record<string, unknown>
  : {}

function localizedNumber(value: unknown) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const input = text(value)?.replace(/\s/g, '')
  if (!input || !/^(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/.test(input)) return null
  const number = Number(input.replaceAll('.', '').replace(',', '.'))
  return Number.isFinite(number) ? number : null
}

function coordinate(value: string | undefined, limit: number) {
  if (!value || !/^-?\d+(?:\.\d+)?$/.test(value.trim())) return null
  const number = Number(value)
  return Math.abs(number) <= limit ? number : null
}

function parseListings(content: string) {
  let data: unknown
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('İlan JSON dosyası okunamadı.')
  }
  const items = record(data)['İlan Listesi']
  if (!Array.isArray(items)) throw new Error('JSON dosyasında “İlan Listesi” bulunamadı.')

  const codes = new Set<string>()
  return items.map((item, index) => {
    const entry = record(item)
    const code = text(entry['İlan no'])
    const title = text(entry['Başlık'])
    if (!code || !/^[\w-]{1,128}$/.test(code) || !title || codes.has(code)) {
      throw new Error(`${index + 1}. ilanın kaynak kodu veya başlığı geçersiz ya da kaynak kodu tekrarlanıyor.`)
    }
    codes.add(code)
    const category = text(entry['Kategoriler'])
    const [, propertyType, operation, subtype] = category?.split(',').map(part => part.trim()) ?? []
    const priceText = text(entry['Fiyat'])
    const price = priceText?.match(/^([\d.,\s]+)\s*([\p{L}₺€$£]+)?$/u)
    const currency = price?.[2]?.toUpperCase()
    const [latitude, longitude] = text(entry['Konum'])?.split(',') ?? []
    const features = record(entry['Özellikler'])
    const images = Array.isArray(entry['Aktif Görsel Listesi']) ? entry['Aktif Görsel Listesi'] : []
    const row: SahibindenImportRow = {
      kaynak_kodu: code,
      baslik: title,
      fiyat: localizedNumber(price?.[1]),
      para_birimi: currency === '₺' ? 'TL' : currency ?? null,
      fiyat_metin: priceText,
      kategori: category,
      emlak_turu: propertyType || null,
      islem_turu: operation || null,
      alt_tur: subtype || null,
      adres: text(entry['Adres']),
      enlem: coordinate(latitude, 90),
      boylam: coordinate(longitude, 180),
      oda_sayisi: text(features['Oda Sayısı']),
      m2_brut: localizedNumber(features['m² (Brüt)']),
      m2_net: localizedNumber(features['m² (Net)']),
      gorsel_sayisi: images.length,
    }
    return { row, coverName: text(images[0]) }
  })
}

function filename(path: string) {
  return path.split(/[/\\]/).pop() ?? ''
}

async function resizeCover(blob: Blob) {
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  try {
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Kapak fotoğrafı işlenemedi.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      cover => cover ? resolve(cover) : reject(new Error('Kapak fotoğrafı JPEG biçimine dönüştürülemedi.')),
      'image/jpeg', 0.8,
    ))
  } finally {
    bitmap.close()
    canvas.width = canvas.height = 0
  }
}

export async function importSahibindenFile(file: File, progress: (done: number, total: number) => void) {
  const isZip = /\.zip$/i.test(file.name)
  if (!isZip && !/\.json$/i.test(file.name)) throw new Error('Bir ZIP veya JSON dosyası seçin.')
  const reader = isZip ? new ZipReader(new BlobReader(file)) : null
  let missingCovers = 0
  const rows: SahibindenImportRow[] = []

  try {
    const entries = (await reader?.getEntries() ?? []).filter((entry): entry is FileEntry => !entry.directory)
    const json = entries.find(entry => /^ilanBilgileri_[^/\\]+\.json$/i.test(entry.filename))
    if (isZip && !json) throw new Error('ZIP dosyasının kökünde ilan bilgileri JSON dosyası bulunamadı.')
    const listings = parseListings(await (json ? json.getData(new TextWriter()) : file.text()))
    progress(0, listings.length)

    const images = new Map(entries
      .filter(entry => /(?:^|[/\\])MedyaBilgileri_[^/\\]+[/\\].*\.jpe?g$/i.test(entry.filename))
      .map(entry => [filename(entry.filename), entry]))
    const covers = isZip
      ? await existingSahibindenCovers(listings.map(({ row }) => ({ kaynak_kodu: row.kaynak_kodu, baslik: row.baslik })))
      : new Map<string, string>()

    for (const { row, coverName } of listings) {
      if (isZip && row.gorsel_sayisi === 0) {
        row.kapak_yolu = null
        row.kapak_kaynak_adi = null
      } else if (isZip && coverName && covers.get(row.kaynak_kodu) !== coverName) {
        const entry = images.get(filename(coverName))
        if (entry) {
          const path = row.kaynak_kodu + '.jpg'
          const cover = await entry.getData(new BlobWriter('image/jpeg'))
            .then(resizeCover)
            .catch(() => { throw new Error(`Kapak fotoğrafı okunamadı: ${row.baslik}`) })
          await uploadSahibindenCover(path, cover)
          row.kapak_yolu = path
          row.kapak_kaynak_adi = coverName
        } else {
          missingCovers++
        }
      }
      rows.push(row)
      progress(rows.length, listings.length)
    }
  } finally {
    await reader?.close()
  }

  return { summary: await importSahibindenListings(rows), missingCovers }
}
