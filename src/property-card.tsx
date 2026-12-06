import { Icon } from './icon'
import { useState } from 'react'
import { sahibindenCoverUrl } from './lib/api'
import { categories, listingTitle, money, propertyOperations, propertyStatuses } from './lib/format'
import type { Profile, PropertyWithListing } from './types'

export function propertyAdvisor(row: PropertyWithListing, advisors?: Pick<Profile, 'id' | 'ad_soyad'>[]) {
  return row.sorumlu_id
    ? advisors?.find(advisor => advisor.id === row.sorumlu_id)?.ad_soyad
    : row.sahibinden_ilanlar?.danisman_adi
}

export function PropertyCover({ path, large = false }: { path?: string | null; large?: boolean }) {
  const [failedPath, setFailedPath] = useState<string>()
  return <span className={large ? 'property-cover property-cover-large' : 'property-cover'}>
    {path && path !== failedPath
      ? <img src={sahibindenCoverUrl(path)} alt={large ? 'Portföy kapak fotoğrafı' : ''}
          loading={large ? 'eager' : 'lazy'} decoding="async" onError={() => setFailedPath(path)} />
      : <Icon path="M3 10l9-7 9 7v10H3z M9 20v-7h6v7" />}
  </span>
}

export function PropertyPrice({ row }: { row: PropertyWithListing }) {
  return <strong>{row.fiyat === null ? 'Fiyat belirtilmemiş' : money(row.fiyat) + (row.islem_tipi === 'kiralik' ? '/ay' : '')}</strong>
}

export function PropertyAdvisorBadge({ name }: { name?: string | null }) {
  return <span className="property-advisor">{name || 'Danışman atanmamış'}</span>
}

export function PropertyCardContent({ row, advisor }: { row: PropertyWithListing; advisor?: string | null }) {
  return <span className="property-card-content">
    <PropertyCover path={row.sahibinden_ilanlar?.kapak_yolu} />
    <span className="property-card-body">
      <span className="eyebrow">{row.portfoy_no} · {propertyOperations[row.islem_tipi]}</span>
      <strong>{listingTitle(row.baslik)}</strong>
      <PropertyPrice row={row} />
      <PropertyAdvisorBadge name={advisor} />
      <span className="muted">{[row.mahalle, categories[row.kategori], propertyStatuses[row.durum]].filter(Boolean).join(' · ')}</span>
    </span>
  </span>
}
