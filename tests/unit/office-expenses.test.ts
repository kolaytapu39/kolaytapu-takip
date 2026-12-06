import { expect, test } from 'vitest'
import { expenseTotals, formatExpenseInput, incomeByMonth } from '../../src/lib/office-expenses'

test('net giderlerin tamamını düşer ve ödenen ile ödenecek tutarı ayırır', () => {
  const expenses = [{ tutar: 1000, odendi: true }, { tutar: 375, odendi: false }]
  expect(expenseTotals(expenses, 1200)).toEqual({ total: 1375, paid: 1000, due: 375, income: 1200, net: -175 })
  expect(expenseTotals([], 350).net).toBe(350)
})

test('işlemin tamamlanma ayı İstanbul saatine göre belirlenir', () => {
  expect([...incomeByMonth([
    { ofis_payi: 80, tamamlanma_tarihi: '2026-11-30T20:59:59Z' },
    { ofis_payi: 100, tamamlanma_tarihi: '2026-11-30T21:00:00Z' },
    { ofis_payi: 150, tamamlanma_tarihi: '2026-12-01T21:00:00Z' },
    { ofis_payi: 300, tamamlanma_tarihi: null },
  ])]).toEqual([['2026-11-01', 80], ['2026-12-01', 250]])
})

test('tutar girişi binlik ayraç ekler ve kuruşu korur', () => {
  expect(formatExpenseInput('15000,25')).toBe('15.000,25')
  expect(formatExpenseInput('15.000,')).toBe('15.000,')
})
