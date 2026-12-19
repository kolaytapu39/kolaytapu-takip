import { useState, type FormEvent } from 'react'
import { formValues, Notice, Select, useQuery, useSave } from './components'
import * as api from './lib/api'
import { csvBlob, exportNames, getAdvisorSaleExport, getExportSheets, type ExportKind } from './lib/exports'
import { day } from './lib/format'
import type { Profile } from './types'

const kinds = Object.keys(exportNames) as ExportKind[]

export function ExcelExport({ broker }: { broker: boolean }) {
  const save = useSave()
  const [ready, setReady] = useState('')
  function download(kind?: ExportKind) {
    setReady('')
    void save.run(async () => {
      try {
        const sheets = broker ? await getExportSheets(kind ? [kind] : kinds) : [await getAdvisorSaleExport()]
        const today = day()
        const file = broker && !kind ? 'Hepsi' : sheets[0].file
        const filename = `KolayTapu_${file}_${today}.${kind ? 'csv' : 'xlsx'}`
        const blob = kind ? csvBlob(sheets[0]) : await workbook(sheets)
        const url = URL.createObjectURL(blob)
        const link = document.createElement('a')
        link.href = url
        link.download = filename
        document.body.append(link)
        link.click()
        link.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
        setReady(filename)
      } catch {
        throw new Error('Dışa aktarma tamamlanamadı. Lütfen tekrar deneyin.')
      }
    })
  }

  return <section className="panel form"><h2>Excel'e aktar</h2>
    {broker && <div className="fields">{kinds.map(kind => <button className="secondary" key={kind} type="button" onClick={() => download(kind)} disabled={save.busy}>
      {exportNames[kind][0]} · CSV indir
    </button>)}</div>}
    <button className="secondary" type="button" onClick={() => download()} disabled={save.busy}>{broker ? 'Hepsini indir (.xlsx)' : 'Satış ve kiralamamı indir (.xlsx)'}</button>
    {save.busy && <Notice>Dosya hazırlanıyor…</Notice>}
    {save.error && <Notice error>{save.error}</Notice>}
    {ready && <Notice>{ready} hazırlandı.</Notice>}
  </section>
}

export async function workbook(sheets: Awaited<ReturnType<typeof getExportSheets>>) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  return writeXlsxFile(sheets.map(sheet => ({
    sheet: sheet.name,
    stickyRowsCount: 1,
    data: [sheet.headers.map(value => ({ value, fontWeight: 'bold' as const })), ...sheet.rows],
  }))).toBlob()
}

export function OfficeUsers({ profile }: { profile: Profile }) {
  const { data, error } = useQuery(api.officeProfiles)
  return <section className="panel form"><h2>Kullanıcılar</h2>
    {data ? data.map(row => <OfficeUser key={row.id} row={row} self={row.id === profile.id} />) :
      <Notice error={Boolean(error)}>{error ?? 'Kullanıcılar yükleniyor…'}</Notice>}
    {data?.length === 0 && <Notice>Kullanıcı bulunamadı.</Notice>}
  </section>
}

function OfficeUser({ row, self }: { row: Profile; self: boolean }) {
  const save = useSave()
  const [saved, setSaved] = useState(false)
  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    setSaved(false)
    void save.run(async () => {
      await api.saveOfficeProfile(row.id, { rol: values.text('rol') as Profile['rol'], aktif: values.text('aktif') === 'true' })
      setSaved(true)
    })
  }
  return <form className="form office-user" onSubmit={submit} onChange={() => setSaved(false)}>
    <div><strong>{row.ad_soyad}</strong><p className="muted">{row.email}</p></div>
    {self ? <p className="muted">Kendi hesabınız · Broker</p> :
      <fieldset className="form" disabled={save.busy}>
        <div className="fields">
          <Select label="Rol" name="rol" options={{ broker: 'Broker', danisman: 'Danışman' }} defaultValue={row.rol} />
          <Select label="Durum" name="aktif" options={{ true: 'Aktif', false: 'Pasif' }} defaultValue={String(row.aktif)} />
        </div>
        <button className="secondary justify-self-start" disabled={save.busy}>Kullanıcıyı kaydet</button>
      </fieldset>}
    {save.error && <Notice error>{save.error}</Notice>}
    {saved && <Notice>Kullanıcı güncellendi.</Notice>}
  </form>
}
