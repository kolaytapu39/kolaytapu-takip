import type { Expense, ExpenseCategory, OfficeIncome } from '../types'
import { istanbulDay } from './format'

export const expenseCategories: Record<ExpenseCategory, string> = {
  kira: 'Kira', ilan_platformu: 'İlan platformu', faturalar: 'Faturalar', personel: 'Personel',
  reklam_tabela: 'Reklam / tabela', vergi_muhasebe: 'Vergi / muhasebe', arac_ulasim: 'Araç / ulaşım', diger: 'Diğer',
}

const monthLabel = new Intl.DateTimeFormat('tr-TR', { month: 'long', timeZone: 'Europe/Istanbul' })
export const expenseMonthLabel = (date: string) => monthLabel.format(new Date(date + 'T12:00:00Z'))

export function expenseTotals(expenses: Pick<Expense, 'tutar' | 'odendi'>[], income: number) {
  const total = expenses.reduce((sum, row) => sum + row.tutar, 0)
  const paid = expenses.reduce((sum, row) => sum + (row.odendi ? row.tutar : 0), 0)
  return { total, paid, due: total - paid, income, net: income - total }
}

export function incomeByMonth(rows: OfficeIncome[]) {
  const amounts = new Map<string, number>()
  for (const row of rows) {
    if (!row.tamamlanma_tarihi) continue
    const month = istanbulDay(new Date(row.tamamlanma_tarihi)).slice(0, 7) + '-01'
    amounts.set(month, (amounts.get(month) ?? 0) + row.ofis_payi)
  }
  return amounts
}

export function formatExpenseInput(value: string) {
  const [whole, ...fraction] = value.replace(/[^\d,]/g, '').split(',')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  const sign = value.startsWith('-') ? '-' : ''
  return sign + (fraction.length ? grouped + ',' + fraction.join('') : grouped)
}
