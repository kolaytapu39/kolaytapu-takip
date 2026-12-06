import { expect, it, vi } from 'vitest'
import { csvBlob, exportNames, getExportSheets, type ExportKind } from '../../src/lib/exports'

vi.mock('../../src/lib/api', () => ({
  checkBrokerAccess: async () => {},
  advisors: async () => [{ id: 'a', ad_soyad: 'Danışman A' }],
  exportRecords: {
    customers: async () => [{
      id: 'm1', ad_soyad: 'Çağla', telefon: '+447700900123', durum: 'aktif', danisman_id: 'a',
      sonraki_takip: '2026-01-01', created_at: '2025-12-31T21:15:00Z', notlar: '=1+1',
    }],
    showings: async () => [], properties: async () => [], sales: async () => [], corrections: async () => [],
    plots: async () => [], contractors: async () => [], presentations: async () => [],
    tasks: async () => [],
  },
}))

it('dokuz Excel sayfasının başlıklarını ve sırasını korur', async () => {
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
