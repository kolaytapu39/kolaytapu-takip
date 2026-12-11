import type { WhatsAppContact } from '../types'

export function fillWhatsAppTemplate(template: string, contact: Pick<WhatsAppContact, 'ad_soyad' | 'son_gosterilen_portfoy'>, advisorName: string) {
  const values: Record<string, string> = {
    musteri: contact.ad_soyad.trim().split(/\s+/)[0],
    danisman: advisorName,
    portfoy: contact.son_gosterilen_portfoy ?? 'portföy',
  }
  return template.replace(/\{(musteri|danisman|portfoy)\}/g, (_, key: string) => values[key])
}

const turkishList = new Intl.ListFormat('tr-TR', { type: 'conjunction' })

export function formatWhatsAppHomes(homes: string[]) {
  return homes.length ? turkishList.format(homes) : null
}
