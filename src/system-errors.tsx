import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Notice, useQuery, useSave } from './components'
import { clearSystemErrors, systemErrors } from './lib/api'
import { displayDate } from './lib/format'

export function SystemErrors() {
  const [revision, setRevision] = useState(0)
  return <ErrorList key={revision} cleared={() => setRevision(value => value + 1)} />
}

function ErrorList({ cleared }: { cleared: () => void }) {
  const { data, error } = useQuery(systemErrors)
  const { hash } = useLocation()
  const save = useSave()

  useEffect(() => {
    if (hash === '#sistem-hatalari') document.getElementById('sistem-hatalari')?.scrollIntoView()
  }, [hash])

  return <section id="sistem-hatalari" className="panel form">
    <h2>Sistem hataları</h2>
    <button type="button" className="danger justify-self-start" disabled={save.busy || !data?.length}
      onClick={() => {
        if (window.confirm('Tüm sistem hata kayıtları silinsin mi?')) {
          void save.run(async () => {
            await clearSystemErrors()
            cleared()
          })
        }
      }}>Temizle</button>
    {save.error && <Notice error>{save.error}</Notice>}
    {error ? <Notice error>{error}</Notice> : !data ? <Notice>Sistem hataları yükleniyor…</Notice> :
      data.length === 0 ? <Notice>Hata kaydı yok.</Notice> :
        <ul className="form">{data.map(row => <li key={row.id} className="record break-words">
          <strong>{row.mesaj}</strong>
          <p className="muted">{displayDate(row.created_at)} · {row.sayfa} · {row.surum}</p>
          <details>
            <summary>Ayrıntı</summary>
            <p className="whitespace-pre-wrap">{row.ayrinti}</p>
            <p>{row.tarayici}</p>
            <p>Kullanıcı ID {row.kullanici_id}</p>
          </details>
        </li>)}</ul>}
  </section>
}
