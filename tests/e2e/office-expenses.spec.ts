import { createClient } from '@supabase/supabase-js'
import { expect, test, type Page } from '@playwright/test'
import { day, money, monthRange } from '../../src/lib/format'

const password = 'Yerel-Test-2026!'

async function signIn(page: Page, email: string) {
  await page.goto('/menu')
  await page.getByLabel('E-posta').fill(email)
  await page.getByLabel('Şifre', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Menü', exact: true })).toBeVisible()
}

test('broker tek seferlik ve düzenli giderleri yönetir', async ({ page }) => {
  const broker = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  expect((await broker.auth.signInWithPassword({ email: 'broker@example.test', password })).error).toBeNull()
  const suffix = crypto.randomUUID().slice(0, 8)
  const recurring = 'Elektrik ' + suffix
  const oneTime = 'Tabela ' + suffix
  const firstMonth = monthRange(day()).start
  const expense = (name: string) => page.getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) })
  const next = () => page.getByRole('button', { name: 'Sonraki ay', exact: true }).click()
  const previous = () => page.getByRole('button', { name: 'Önceki ay', exact: true }).click()

  async function add(name: string, amount: string, repeats: boolean) {
    await page.getByRole('button', { name: '+ Gider ekle', exact: true }).click()
    await page.getByLabel('Ad', { exact: true }).fill(name)
    await page.getByLabel('Tutar (TL)').fill(amount)
    await page.getByLabel('Tarih', { exact: true }).fill(firstMonth)
    await expect(page.getByRole('radio', { name: 'Hayır', exact: true })).toBeChecked()
    if (repeats) {
      await page.getByRole('radio', { name: 'Faturalar', exact: true }).check()
      await page.getByRole('radio', { name: 'Evet', exact: true }).check()
      await expect(page.getByLabel('Ayın kaçında ödeniyor?')).toHaveValue('1')
      await page.getByLabel('Ayın kaçında ödeniyor?').fill('31')
      await page.getByRole('switch', { name: /Tutar her ay değişiyor mu/ }).check()
    }
    await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
    await expect(expense(name)).toBeVisible()
  }

  try {
    await signIn(page, 'broker@example.test')
    await page.getByRole('link', { name: 'Ofis giderleri', exact: true }).click()
    await add(recurring, '1250', true)
    await expect(expense(recurring).getByText('Düzenli', { exact: true })).toBeVisible()
    await add(oneTime, '250', false)
    await expense(oneTime).getByRole('checkbox', { name: oneTime + ' ödendi' }).check()
    await expect(expense(oneTime).getByRole('checkbox')).toBeChecked()

    await next()
    await expect(expense(recurring).getByText('Tahmini', { exact: true })).toBeVisible()
    await expect(expense(recurring)).toContainText(money(1250))
    await expect(expense(oneTime)).toHaveCount(0)
    await next()
    await expect(expense(recurring)).toContainText(money(1250))

    await previous()
    await expense(recurring).getByRole('button', { name: 'Düzenle', exact: true }).click()
    await page.getByLabel('Tutar (TL)').fill('1750')
    await page.getByRole('checkbox', { name: 'Bundan sonraki aylara da uygula' }).check()
    await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
    await expect(expense(recurring)).toContainText(money(1750))
    await expect(expense(recurring).getByText('Tahmini', { exact: true })).toHaveCount(0)
    await next()
    await expect(expense(recurring)).toContainText(money(1750))
    await previous()
    await previous()
    await expect(expense(recurring)).toContainText(money(1250))
    await expect(expense(oneTime).getByRole('checkbox')).toBeChecked()

    await next()
    await expense(recurring).getByRole('button', { name: 'Düzenle', exact: true }).click()
    await page.getByRole('button', { name: 'Düzenli ödemeyi durdur', exact: true }).click()
    const confirmation = page.getByRole('dialog', { name: 'Düzenli ödeme durdurulsun mu?' })
    await confirmation.getByRole('button', { name: 'Ödemeyi durdur', exact: true }).click()
    await expect(expense(recurring)).toBeVisible()
    await next()
    await expect(page.getByRole('heading', { name: 'Giderler', exact: true })).toBeVisible()
    await expect(expense(recurring)).toHaveCount(0)

    await page.getByRole('radio', { name: 'Yıl', exact: true }).check()
    await expect(page.getByRole('table').getByRole('row')).toHaveCount(13)
  } finally {
    expect((await broker.from('giderler').delete().in('ad', [recurring, oneTime])).error).toBeNull()
    expect((await broker.from('gider_kalemleri').delete().eq('ad', recurring)).error).toBeNull()
  }
})

test('danışman gider menüsünü ve Excel seçeneklerini görmez, gider bağlantısı görevleri açar', async ({ page }) => {
  await signIn(page, 'danisman-b@example.test')
  await expect(page.getByRole('link', { name: 'Ofis giderleri', exact: true })).toHaveCount(0)
  await page.goto('/giderler')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
  await page.goto('/ayarlar')
  await expect(page.getByRole('heading', { name: "Excel'e aktar", exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: /Giderler|Düzenli ödemeler/ })).toHaveCount(0)
})
