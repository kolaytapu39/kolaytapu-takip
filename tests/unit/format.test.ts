import { describe, expect, it } from 'vitest'
import { day, istanbulDay, istanbulMidnight, localDateTime, monthRange, phoneLinkNumber, phoneMask,
  requiredPhone, shiftDay, weekRange, whatsappNumber, quickTaskTime } from '../../src/lib/format'

describe('Türkiye tarih sınırları', () => {
  it('İstanbul gece yarısını UTC’ye çevirir', () => {
    expect(istanbulMidnight('2026-01-01')).toBe('2025-12-31T21:00:00.000Z')
    expect(istanbulMidnight('2026-07-01')).toBe('2026-06-30T21:00:00.000Z')
  })

  it('31 Aralık ve 1 Ocak ayrımını İstanbul saatine göre yapar', () => {
    expect(istanbulDay(new Date('2025-12-31T20:59:59Z'))).toBe('2025-12-31')
    expect(istanbulDay(new Date('2025-12-31T21:00:00Z'))).toBe('2026-01-01')
    expect(localDateTime(new Date('2025-12-31T21:00:00Z'))).toBe('2026-01-01T00:00')
    expect(shiftDay('2025-12-31', 1)).toBe('2026-01-01')
    expect(shiftDay('2026-01-01', -1)).toBe('2025-12-31')
    expect(day()).toBe(istanbulDay())
  })

  it.each([
    ['2026-04-18T21:30:00Z', '2026-04-20'],
    ['2026-04-29T21:30:00Z', '2026-05-01'],
    ['2026-12-31T20:59:59Z', '2027-01-01'],
    ['2026-12-31T21:00:00Z', '2027-01-02'],
  ])('İstanbul saatinde %s anından sonraki takvim gününü bulur', (instant, expected) => {
    expect(shiftDay(istanbulDay(new Date(instant)), 1)).toBe(expected)
  })

  it('hafta ve ay aralıklarının sonunu hariç tutar', () => {
    expect(weekRange('2026-01-01')).toEqual({ start: '2025-12-29', end: '2026-01-05' })
    expect(weekRange('2026-01-05', -1)).toEqual(weekRange('2026-01-01'))
    expect(monthRange('2025-12-31')).toEqual({ start: '2025-12-01', end: '2026-01-01' })
    expect(monthRange('2026-01-01', -1)).toEqual(monthRange('2025-12-31'))
    expect(monthRange('2024-02-29')).toEqual({ start: '2024-02-01', end: '2024-03-01' })
  })
})

describe('telefon', () => {
  it.each(['5551234567', '0 (555) 123 45 67', '+90 555 123 45 67', '905551234567'])('TR numarasını normalize eder: %s', value => {
    expect(requiredPhone(value)).toBe('5551234567')
    expect(phoneLinkNumber(requiredPhone(value))).toBe('+905551234567')
    expect(whatsappNumber(requiredPhone(value))).toBe('905551234567')
  })

  it('yazarken + işaretini korur ve yabancı numarayı kısaltmaz', () => {
    expect(phoneMask('5')).toBe('0 5')
    expect(phoneMask('5551234567')).toBe('0 555 123 45 67')
    expect(phoneMask('+')).toBe('+')
    expect(phoneMask('+44 (7700) 900123')).toBe('+447700900123')
    expect(requiredPhone(phoneMask('+44 (7700) 900123'))).toBe('+447700900123')
    expect(phoneLinkNumber('+447700900123')).toBe('+447700900123')
    expect(whatsappNumber('+447700900123')).toBe('447700900123')
    expect(requiredPhone('+12345678')).toBe('+12345678')
    expect(requiredPhone('+123456789012345')).toBe('+123456789012345')
  })

  it.each(['', '+', '+012345678', '+1234567', '+1234567890123456', '55512345678'])('geçersiz numarayı reddeder: %s', value => {
    expect(() => requiredPhone(phoneMask(value))).toThrow('Telefonu')
  })
})

describe('hızlı görev saati', () => {
  it('metindeki ilk geçerli 24 saatlik HH:MM değerini alır', () => {
    expect(quickTaskTime('örn. 14:00 tapu randevusu')).toBe('14:00')
    expect(quickTaskTime('09:30 veya 13:40')).toBe('09:30')
    expect(quickTaskTime('24:00 değil, 00:00')).toBe('00:00')
  })

  it('saat içermeyen metinleri ve geçersiz kısmi saatleri boş bırakır', () => {
    for (const text of ['Tapu randevusu', '24:00', '14:60', '114:00', '14:00:30', '4:00']) {
      expect(quickTaskTime(text)).toBeNull()
    }
  })
})
