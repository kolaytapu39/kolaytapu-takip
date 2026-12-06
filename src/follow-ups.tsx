import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import * as api from './lib/api'
import { Notice, PagedList, Select, useSave } from './components'
import { day, money, phoneLinkNumber } from './lib/format'
import { WhatsAppButton } from './whatsapp'
import type { DueCustomer, Profile } from './types'

export function FollowUpCard({ profile, today, refreshCount }: { profile: Profile; today: string; refreshCount: () => void }) {
  const [revision, setRevision] = useState(0)
  const [notice, setNotice] = useState('')
  const advisor = profile.rol === 'broker' ? undefined : profile.id
  const load = useCallback((offset: number) => api.dueCustomers(today, advisor, offset), [today, advisor])

  return <section className="panel form">
    <h2>Müşteri takipleri</h2>
    {notice && <Notice>{notice}</Notice>}
    <PagedList key={`${today}-${revision}`} load={load} empty="Bekleyen müşteri takibi yok." render={row =>
      <FollowUpRow key={row.id} row={row} today={today} profile={profile} updated={changed => {
        setNotice(changed ? '' : 'Takip başka bir oturumda değişti. Liste güncellendi.')
        setRevision(value => value + 1)
        refreshCount()
      }} />
    } />
  </section>
}

function FollowUpRow({ row, today, profile, updated }: {
  row: DueCustomer; today: string; profile: Profile; updated: (changed: boolean) => void
}) {
  const save = useSave()
  const [delay, setDelay] = useState('')
  const lateDays = (Date.parse(today) - Date.parse(row.sonraki_takip)) / 86_400_000
  const budget = [row.butce_min, row.butce_max].filter(value => value !== null).map(money).join(' – ')

  function update(next: string | null) {
    void save.run(async () => updated(await api.updateFollowUp(row.id, row.sonraki_takip, next)))
  }

  return <li className="record">
    <div className="flex flex-wrap items-center gap-2">
      <Link className="back inline-flex min-h-11 items-center" to={`/musteriler/${row.id}`}><strong>{row.ad_soyad}</strong></Link>
      {lateDays > 0 && <span className="follow-up rounded-full px-2 py-1 text-sm font-semibold">{lateDays} gün gecikti</span>}
    </div>
    {profile.rol === 'broker' && <p>{row.danisman?.ad_soyad}</p>}
    <p>Bütçe: {budget || 'Belirtilmedi'}</p>
    {row.son_gosterilen_portfoy && <p>Son gösterilen portföy: {row.son_gosterilen_portfoy}</p>}
    <div className="actions">
      <a className="secondary" href={`tel:${phoneLinkNumber(row.telefon)}`}>Ara</a>
      <WhatsAppButton contact={row} advisorName={profile.ad_soyad} />
      <button type="button" className="secondary" disabled={save.busy} onClick={() => update(null)}>Tamamlandı</button>
    </div>
    <form className="actions" onSubmit={event => {
      event.preventDefault()
      if (delay) update(day(Number(delay.slice(1))))
    }}>
      <Select label="Erteleme süresi" value={delay} disabled={save.busy} onChange={event => setDelay(event.target.value)}
        options={{ '': 'Süre seçin', d1: '1 gün', d3: '3 gün', d7: '1 hafta' }} />
      <button className="secondary self-end" disabled={save.busy || !delay}>Ertele</button>
    </form>
    {save.error && <Notice error>{save.error}</Notice>}
  </li>
}
