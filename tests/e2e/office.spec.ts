import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { day, displayDate, displayWeekdayDate, shiftDay } from '../../src/lib/format'

const password = 'Yerel-Test-2026!'

async function signIn(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('E-posta').fill(email)
  await page.getByLabel('Şifre', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click()
}

test('danışman ilk şifresini değiştirir, takip, gösterim, takvim ve satış işlemlerini yapar', async ({ page }) => {
  await signIn(page, 'danisman-a@example.test')
  await expect(page.getByRole('heading', { name: 'İlk giriş: kendi şifreni belirle' })).toBeVisible()
  await page.goto('/satislar')
  await expect(page.getByRole('heading', { name: 'İlk giriş: kendi şifreni belirle' })).toBeVisible()
  await page.getByLabel('Yeni şifre', { exact: true }).fill('Yeni-Yerel-Test-2026!')
  await page.getByLabel('Yeni şifre tekrar').fill('Yeni-Yerel-Test-2026!')
  await page.getByRole('button', { name: 'Kaydet ve devam et' }).click()

  const followUps = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Bugün aranacaklar' }) })
  await expect(followUps.getByText('Aranacak Müşteri')).toBeVisible()
  await expect(followUps.getByRole('link', { name: 'Ara', exact: true })).toHaveAttribute('href', 'tel:+905550000011')
  await page.getByRole('link', { name: 'Müşteriler', exact: true }).click()
  await page.getByRole('link', { name: 'Ofis Müşterileri' }).click()
  await expect(page.getByText('Ofis Müşterisi', { exact: true })).toBeVisible()
  await expect(page.getByText('+447700900012')).toHaveCount(0)

  await page.getByRole('link', { name: 'Müşteri ekle' }).click()
  await page.getByLabel('Ad soyad').fill('Uluslararası Müşteri')
  await page.getByLabel('Telefon', { exact: true }).fill('+44 7700 900099')
  await page.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Uluslararası Müşteri' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Ara', exact: true })).toHaveAttribute('href', 'tel:+447700900099')
  await page.getByRole('button', { name: 'WhatsApp', exact: true }).click()
  await page.getByRole('button', { name: 'Genel takip', exact: true }).click()
  await expect(page.getByRole('link', { name: "WhatsApp'ta aç" }))
    .toHaveAttribute('href', /^https:\/\/wa\.me\/447700900099\?text=/)
  await page.getByRole('button', { name: 'Kapat', exact: true }).click()

  await page.getByRole('link', { name: 'Gösterim+' }).click()
  await page.getByRole('radio', { name: 'Ofis dışı ev', exact: true }).check()
  await page.getByLabel('Ofis dışı adres').fill('Takvim Test Adresi')
  await page.getByRole('button', { name: /Aranacak Müşteri/ }).click()
  const date = (await page.getByLabel('Gösterim tarihi ve saati (Türkiye)').inputValue()).slice(0, 10)
  await page.getByLabel('Gösterim tarihi ve saati (Türkiye)').fill(date + 'T12:00')
  await page.getByRole('button', { name: 'Gösterimi kaydet' }).click()
  await expect(page.getByRole('heading', { name: 'Gösterim kaydedildi' })).toBeVisible()

  await page.goto('/takvim?gun=' + date + '&gorunum=gun')
  await expect(page.getByText('Takvim Test Adresi', { exact: true })).toBeVisible()
  await expect(page.getByText(/Test Müteahhidi/)).toBeVisible()
  for (const view of [{ name: 'Hafta', grid: 'Haftalık gösterimler' }, { name: 'Ay', grid: 'Aylık gösterimler' }]) {
    await page.getByRole('button', { name: view.name, exact: true }).click()
    const cell = page.locator(`[aria-label="${view.grid}"] button[aria-pressed="true"]`)
    await expect(cell).toHaveAccessibleName(/1 gösterim/)
    await cell.click()
    await expect(page.getByText('Takvim Test Adresi', { exact: true })).toBeVisible()
  }

  await page.goto('/satislar/yeni')
  await page.getByRole('button', { name: /Merkez Test Dairesi/ }).click()
  await page.getByRole('button', { name: /Aranacak Müşteri/ }).click()
  await page.getByLabel('Satış tutarı (TL)', { exact: true }).fill('1000000')
  await page.getByRole('button', { name: 'Satışı kaydet' }).click()
  await expect(page.getByRole('heading', { name: 'Satış detayı' })).toBeVisible()
  await expect(page.getByText('Merkez Test Dairesi', { exact: true })).toBeVisible()
  await page.goto('/ayarlar')
  await expect(page.getByRole('heading', { name: 'Ayarlar' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sistem hataları' })).toHaveCount(0)
})

test('broker Pano, hata kaydı, temizleme ve Excel indirmeyi kullanır', async ({ page }) => {
  await signIn(page, 'broker@example.test')
  await expect(page.getByRole('link', { name: 'Ayarlar' })).toBeVisible()
  const logged = page.waitForResponse(response => response.url().endsWith('/rest/v1/hata_kayitlari') && response.request().method() === 'POST')
  await page.evaluate(() => {
    const error = new Error('Tarayıcı hata kayıt testi')
    for (let i = 0; i < 3; i++) window.dispatchEvent(new ErrorEvent('error', { error }))
  })
  expect((await logged).status()).toBe(201)
  await page.goto('/ayarlar')
  const logs = page.locator('#sistem-hatalari')
  await expect(async () => {
    await page.reload()
    await expect(logs.getByText('Tarayıcı hata kayıt testi', { exact: true })).toHaveCount(1, { timeout: 1000 })
  }).toPass({ timeout: 10_000 })
  await expect(page.getByText(/^Uygulama sürümü [0-9a-f]{7,}$/)).toBeVisible()

  await page.goto('/pano')
  await expect(page.getByRole('heading', { name: 'Pano' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Son 20 gösterim' })).toBeVisible()
  await page.getByRole('link', { name: 'Kayıtları aç' }).click()
  await expect(logs.getByRole('heading', { name: 'Sistem hataları' })).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await logs.getByRole('button', { name: 'Temizle' }).click()
  await expect(logs.getByText('Hata kaydı yok.')).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Hepsini indir (.xlsx)' }).click()
  expect((await download).suggestedFilename()).toMatch(/^KolayTapu_Hepsi_\d{4}-\d{2}-\d{2}\.xlsx$/)
})

test('danışman görev ekler, takvim dosyasını indirir, yarına erteler ve tamamlar', async ({ page }) => {
  await signIn(page, 'danisman-b@example.test')
  await expect(page.getByRole('heading', { name: 'Bugünkü görevler' })).toBeVisible()
  await expect(page.getByText('Daire dosyasını hazırla', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: /Görevler/ }).click()
  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '+ Görev', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Görev ekle' })
  const today = await editor.getByLabel('Tarih', { exact: true }).inputValue()
  const tomorrow = shiftDay(today, 1)
  const title = 'Takvim için görev'
  await editor.getByLabel('Başlık', { exact: true }).fill(title)
  await editor.getByLabel('Saat (isteğe bağlı)').fill('14:30')
  await editor.locator('select[name="hatirlat"]').selectOption('15')
  await editor.getByLabel('Not', { exact: true }).fill('Belgeleri hazırla')
  await editor.getByRole('button', { name: 'Kaydet', exact: true }).click()
  const upcoming = page.getByRole('region', { name: /^Yaklaşan görevler/ })
  const row = page.getByRole('listitem').filter({ hasText: title })
  await expect(row).toBeVisible()

  const downloadEvent = page.waitForEvent('download')
  await row.getByRole('button', { name: 'iPhone takvimime ekle' }).click()
  const download = await downloadEvent
  expect(download.suggestedFilename()).toBe('KolayTapu_Gorev.ics')
  const ics = await readFile(await download.path(), 'utf8')
  expect(ics).toContain('DTSTART;TZID=Europe/Istanbul:' + today.replaceAll('-', '') + 'T143000')
  expect(ics).toContain('TRIGGER:-PT15M')
  expect(ics).toContain('DESCRIPTION:Belgeleri hazırla')

  await row.getByRole('button', { name: 'Yarına ertele' }).click()
  await expect(upcoming.getByRole('listitem').filter({ hasText: title })).toBeVisible()
  const calendar = page.getByRole('region', { name: 'Görev takvimi' })
  if (today.slice(0, 7) !== tomorrow.slice(0, 7)) {
    await calendar.getByRole('button', { name: 'Sonraki ay' }).click()
  }
  await calendar.getByRole('button', { name: new RegExp('^' + displayDate(tomorrow)) }).click()
  await expect(row).toBeVisible()
  await row.getByRole('checkbox', { name: /görevini tamamla/ }).click()
  await expect(row.getByRole('checkbox', { name: /görevini yeniden aç/ })).toBeChecked()
  await page.getByRole('button', { name: 'Tamamlananlar', exact: true }).click()
  await expect(row).toBeVisible()

  await row.getByRole('button', { name: 'Sil', exact: true }).click()
  await page.getByRole('dialog', { name: 'Görevi sil' }).getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(row).toHaveCount(0)
})

test('yarına eklenen açık görev Bugün ve Yaklaşan görevler üzerinden bulunur', async ({ page }) => {
  const tomorrow = day(1)
  await signIn(page, 'danisman-b@example.test')
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: /Görevler/ }).click()

  const upcoming = page.getByRole('region', { name: 'Yaklaşan görevler · Yarın (' + displayWeekdayDate(tomorrow) + ')' })
  await expect(upcoming.getByText('Yarın için görev yok')).toBeVisible()
  await upcoming.getByRole('button', { name: '+ Yarına görev ekle' }).click()
  const editor = page.getByRole('dialog', { name: 'Görev ekle' })
  const title = 'Yarın için portföyü kontrol et'
  await expect(editor.getByLabel('Tarih', { exact: true })).toHaveValue(tomorrow)
  await editor.getByLabel('Başlık', { exact: true }).fill(title)
  await editor.getByLabel('Saat (isteğe bağlı)').fill('09:30')
  await editor.getByRole('button', { name: 'Kaydet', exact: true }).click()
  const row = upcoming.getByRole('listitem').filter({ hasText: title })
  await expect(row).toContainText('09:30')
  await expect(row.getByRole('button', { name: 'iPhone takvimime ekle' })).toBeVisible()

  await page.goto('/')
  await page.getByRole('link', { name: 'Yarın: 1 görev' }).click()
  const calendar = page.getByRole('region', { name: 'Görev takvimi' })
  await expect(calendar.getByRole('button', { name: new RegExp('^' + displayDate(tomorrow)) })).toHaveAttribute('aria-pressed', 'true')
  const tomorrowRow = page.getByRole('listitem').filter({ hasText: title })
  await tomorrowRow.getByRole('button', { name: 'Sil', exact: true }).click()
  await page.getByRole('dialog', { name: 'Görevi sil' }).getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(tomorrowRow).toHaveCount(0)
})
