import { expect, it } from 'vitest'
import { fillWhatsAppTemplate, formatWhatsAppHomes } from '../../src/lib/whatsapp-template'

it('şablondaki tekrarları doldurur ve tanımsız alanları korur', () => {
  expect(fillWhatsAppTemplate('{musteri}, {portfoy} için {danisman}. {musteri} {bilinmeyen}',
    { ad_soyad: '  Çağla   Yılmaz ', son_gosterilen_portfoy: 'Merkez Daire' }, 'Işıl'))
    .toBe('Çağla, Merkez Daire için Işıl. Çağla {bilinmeyen}')
})

it('portföy yoksa genel ifadeyi kullanır', () => {
  expect(fillWhatsAppTemplate('{portfoy}', { ad_soyad: 'Çağla', son_gosterilen_portfoy: null }, 'Işıl')).toBe('portföy')
})

it.each([
  [['X'], 'X'],
  [['X', 'Y'], 'X ve Y'],
  [['X', 'Y', 'Z'], 'X, Y ve Z'],
])('gösterilen evleri şablona Türkçe seçim sırasıyla yerleştirir', (homes, expected) => {
  const contact = { ad_soyad: 'Çağla Yılmaz', son_gosterilen_portfoy: formatWhatsAppHomes(homes) }
  expect(fillWhatsAppTemplate('Gezdiğimiz evler: {portfoy}', contact, 'Işıl')).toBe('Gezdiğimiz evler: ' + expected)
})
