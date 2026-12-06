import { useCallback, useId, useRef, useState, type FormEvent } from 'react'
import * as api from './lib/api'
import { Field, formValues, Notice, PagedList, useSave } from './components'
import type { WhatsAppContact, WhatsAppTemplate } from './types'

export function WhatsAppButton({ contact, advisorName }: { contact: WhatsAppContact; advisorName: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [open, setOpen] = useState(false)

  return <>
    <button className="secondary" type="button" aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal()
      setOpen(true)
    }}>WhatsApp</button>
    <dialog ref={dialog} className="whatsapp-sheet" aria-labelledby={titleId} onClose={() => setOpen(false)}>
      <div className="page-heading">
        <h2 id={titleId}>WhatsApp mesajı</h2>
        <button className="secondary" type="button" onClick={() => dialog.current?.close()}>Kapat</button>
      </div>
      {open && <WhatsAppComposer contact={contact} advisorName={advisorName} />}
    </dialog>
  </>
}

function WhatsAppComposer({ contact, advisorName }: { contact: WhatsAppContact; advisorName: string }) {
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState('')

  function choose(template: WhatsAppTemplate) {
    const values: Record<string, string> = {
      musteri: contact.ad_soyad.trim().split(/\s+/)[0],
      danisman: advisorName,
      portfoy: contact.son_gosterilen_portfoy ?? 'portföy',
    }
    setSelected(template.id)
    setMessage(template.metin.replace(/\{(musteri|danisman|portfoy)\}/g, (_, key: string) => values[key]))
  }

  return <div className="form">
    <PagedList load={api.whatsappTemplates} interactive empty="Aktif WhatsApp şablonu yok." render={template =>
      <li key={template.id}><button type="button" aria-pressed={selected === template.id}
        className={selected === template.id ? 'whatsapp-selected' : undefined}
        onClick={() => choose(template)}>{template.baslik}</button></li>
    } />
    <label>Mesaj<textarea rows={5} value={message} onChange={event => setMessage(event.target.value)} /></label>
    {message.trim() && <a className="primary" target="_blank" rel="noopener noreferrer"
      href={`https://wa.me/90${contact.telefon}?text=${encodeURIComponent(message)}`}>WhatsApp'ta aç</a>}
  </div>
}

export function WhatsAppSettings() {
  const [editing, setEditing] = useState<WhatsAppTemplate | 'new' | null>(null)
  const [revision, setRevision] = useState(0)
  const save = useSave()
  const load = useCallback((offset: number) => api.whatsappTemplates(offset, false), [])

  function changed() {
    setEditing(null)
    setRevision(value => value + 1)
  }

  return <section className="panel form">
    <h2>WhatsApp şablonları</h2>
    {editing ? <TemplateForm key={editing === 'new' ? editing : editing.id}
      template={editing === 'new' ? undefined : editing} saved={changed} cancel={() => setEditing(null)} /> :
      <button className="primary justify-self-start" type="button" disabled={save.busy} onClick={() => setEditing('new')}>Şablon ekle</button>}
    {save.error && <Notice error>{save.error}</Notice>}
    <PagedList key={revision} load={load} empty="WhatsApp şablonu yok." render={template =>
      <li key={template.id} className="record">
        <strong>{template.baslik}</strong>
        <p className="muted">{template.aktif ? 'Aktif' : 'Pasif'}</p>
        <div className="actions">
          <button className="secondary" type="button" disabled={save.busy || editing !== null}
            onClick={() => setEditing(template)}>Düzenle</button>
          <button className="secondary" type="button" disabled={save.busy || editing !== null}
            onClick={() => void save.run(async () => {
              await api.setWhatsAppTemplateActive(template.id, !template.aktif)
              changed()
            })}>{template.aktif ? 'Pasife al' : 'Aktifleştir'}</button>
          <button className="danger" type="button" disabled={save.busy || editing !== null} onClick={() => {
            if (!window.confirm(`“${template.baslik}” şablonu silinsin mi?`)) return
            void save.run(async () => {
              await api.deleteWhatsAppTemplate(template.id)
              changed()
            })
          }}>Sil</button>
        </div>
      </li>
    } />
  </section>
}

function TemplateForm({ template, saved, cancel }: { template?: WhatsAppTemplate; saved: () => void; cancel: () => void }) {
  const save = useSave()

  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    const active = new FormData(event.currentTarget).has('aktif')
    void save.run(async () => {
      const baslik = values.text('baslik')
      const metin = values.text('metin')
      const sira = values.number('sira') ?? 0
      if (!baslik || !metin) throw new Error('Şablon başlığını ve mesajını girin.')
      await api.saveWhatsAppTemplate({ baslik, metin, sira, aktif: active }, template?.id)
      saved()
    })
  }

  return <form className="form" onSubmit={submit}>
    <fieldset className="form" disabled={save.busy}>
      <legend>{template ? 'Şablonu düzenle' : 'Yeni şablon'}</legend>
      <Field label="Başlık" name="baslik" autoFocus required defaultValue={template?.baslik} />
      <label>Mesaj<textarea name="metin" required defaultValue={template?.metin} /></label>
      <p className="muted">{'{musteri}, {danisman} ve {portfoy} mesaj hazırlanırken doldurulur.'}</p>
      <Field label="Sıra" name="sira" type="number" step="1" defaultValue={template?.sira ?? 0} />
      <label className="inline-check"><input type="checkbox" name="aktif" defaultChecked={template?.aktif ?? true} /> Aktif</label>
      <div className="actions">
        <button className="primary">{save.busy ? 'Kaydediliyor…' : 'Şablonu kaydet'}</button>
        <button className="secondary" type="button" onClick={cancel}>Vazgeç</button>
      </div>
    </fieldset>
    {save.error && <Notice error>{save.error}</Notice>}
  </form>
}
