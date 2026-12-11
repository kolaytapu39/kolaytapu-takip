import { expect, it, vi } from 'vitest'
import { csvBlob, exportNames, getAdvisorSaleExport, getExportSheets, type ExportKind } from '../../src/lib/exports'

vi.mock('../../src/lib/api', () => ({
  checkBrokerAccess: async () => {},
  advisorSaleExportRows: async () => [{
    portfoy_baslik: 'Kiralık daire', musteri_adi: 'Çağla', islem_tipi: 'kiralama', tutar: 12000,
    danisman_hakedis: 3000, durum: 'tamamlandi', tamamlanma_tarihi: '2025-12-31T21:15:00Z',
    toplam_komisyon: 7500, ofis_payi: 4500, danisman_payi_yuzde: 40,
  }],
  advisors: async () => [{ id: 'a', ad_soyad: 'Danışman A' }],
  exportRecords: {
    customers: async () => [{
      id: 'm1', ad_soyad: 'Çağla', telefon: '+447700900123', durum: 'aktif', danisman_id: 'a',
      sonraki_takip: '2026-01-01', created_at: '2025-12-31T21:15:00Z', notlar: '=1+1',
    }],
    showings: async () => [], properties: async () => [], sales: async () => [], corrections: async () => [],
    plots: async () => [], contractors: async () => [], presentations: async () => [],
    tasks: async () => [],
    expenses: async () => [], recurringExpenses: async () => [],
  },
}))

it('Excel sayfalarının başlıklarını ve sırasını korur', async () => {
  const sheets = await getExportSheets(Object.keys(exportNames) as ExportKind[])
  expect(sheets.map(({ name, headers }) => [name, headers.join(' | ')])).toMatchSnapshot()
})

it('müşteri telefonunu, İstanbul tarihini ve güvenli CSV hücresini dışa aktarır', async () => {
  const [sheet] = await getExportSheets(['customers'])
  const cell = (name: string) => sheet.rows[0][sheet.headers.indexOf(name)]
  expect(cell('Telefon')).toBe('+447700900123')
  expect(cell('Danışman')).toBe('Danışman A')
  expect(cell('Sonraki takip')).toBe('01.01.2026')
  expect(cell('Kayıt tarihi')).toBe('01.01.2026 00:15')
  expect(await csvBlob(sheet).text()).toContain(`;"'=1+1"`)
})


it('danışman Excel dosyasına kiralama kazancını ve yalnız izinli sütunları yazar', async () => {
  const sheet = await getAdvisorSaleExport()
  expect(sheet.headers).toEqual([
    'Portföy', 'Alıcı / kiracı', 'İşlem tipi', 'Tutar (TL)', 'Kazancınız (TL)', 'Durum', 'Tamamlanma tarihi',
  ])
  expect(sheet.rows).toEqual([['Kiralık daire', 'Çağla', 'Kiralama', 12000, 3000, 'Tahsil edildi', '01.01.2026 00:15']])
})
