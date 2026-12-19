import { Uint8ArrayReader, TextWriter, ZipReader } from '@zip.js/zip.js'
import { createClient } from '@supabase/supabase-js'
import { readFile } from 'node:fs/promises'
import { devices, expect, test, type Page } from '@playwright/test'
import { day, displayDate, shiftDay } from '../../src/lib/format'

const password = 'Yerel-Test-2026!'

async function expectNoHorizontalOverflow(page: Page) {
  expect(await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
}

async function signIn(page: Page, email: string) {
  await page.goto('/')
  await page.getByLabel('E-posta').fill(email)
  await page.getByLabel('Şifre', { exact: true }).fill(password)
  const profileResponse = page.waitForResponse(response =>
    response.request().method() === 'GET' && new URL(response.url()).pathname.endsWith('/rest/v1/profiles'))
  await page.getByRole('button', { name: 'Giriş yap', exact: true }).click()
  const profile = await profileResponse
  expect(profile.ok()).toBe(true)
  expect(new URL(profile.url()).searchParams.get('select')).toBe('id,ad_soyad,email,rol,aktif')
}

test('danışman ilk şifresini değiştirir, takip, gösterim, takvim ve satış işlemlerini yapar', async ({ page }) => {
  await signIn(page, 'danisman-a@example.test')
  await expect(page.getByRole('heading', { name: 'İlk giriş: kendi şifreni belirle' })).toBeVisible()
  await page.goto('/satislar')
  await expect(page.getByRole('heading', { name: 'İlk giriş: kendi şifreni belirle' })).toBeVisible()
  await page.getByLabel('Yeni şifre', { exact: true }).fill('Yeni-Yerel-Test-2026!')
  await page.getByLabel('Yeni şifre tekrar').fill('Yeni-Yerel-Test-2026!')
  await page.getByRole('button', { name: 'Kaydet ve devam et' }).click()

  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
  await page.getByText('Bugünkü ofis işleri', { exact: true }).click()
  const followUps = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Müşteri takipleri' }) })
  await expect(followUps.getByText('Aranacak Müşteri')).toBeVisible()
  await expect(followUps.getByRole('link', { name: 'Ara', exact: true })).toHaveAttribute('href', 'tel:+905550000011')
  await page.getByRole('link', { name: 'Müşteriler', exact: true }).click()
  await page.getByRole('link', { name: 'Ofis', exact: true }).click()
  await expect(page.getByText('Ofis Müşterisi', { exact: true })).toBeVisible()
  await expect(page.getByText('+447700900012')).toHaveCount(0)

  await page.getByRole('link', { name: '+ Yeni', exact: true }).click()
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

  await page.getByRole('link', { name: 'Gösterim', exact: true }).click()
  await page.getByRole('button', { name: 'Ofis dışı ev', exact: true }).click()
  await page.getByLabel('Ofis dışı adres').fill('Takvim Test Adresi')
  await page.getByRole('button', { name: 'Müşteri seç', exact: true }).click()
  await page.getByRole('dialog', { name: 'Müşteri seç' }).getByRole('button', { name: /Aranacak Müşteri/ }).click()
  await page.getByText('+ Ayrıntılar', { exact: true }).click()
  const date = (await page.getByLabel('Gösterim tarihi ve saati (Türkiye)').inputValue()).slice(0, 10)
  await page.getByLabel('Gösterim tarihi ve saati (Türkiye)').fill(date + 'T12:00')
  await page.getByRole('radio', { name: 'Orta', exact: true }).check()
  await page.getByRole('radio', { name: 'Düşünüyor', exact: true }).check()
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
  await page.getByRole('button', { name: 'Portföy seç', exact: true }).click()
  await page.getByRole('dialog').getByRole('radio', { name: 'Tümü', exact: true }).check()
  await page.getByRole('dialog').getByRole('button', { name: /Merkez Test Dairesi/ }).click()
  await page.getByLabel('Beklenen tapu tarihi').fill(day())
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
  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
  const advisorFilter = page.getByRole('combobox', { name: /^Danışman/ })
  await expect(advisorFilter.locator('option').first()).toHaveText('Test Broker')
  await page.getByRole('button', { name: '+ Görev', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Görev ekle' })
  await expect(editor.getByRole('combobox', { name: /^Kime/ }).locator('option').first()).toHaveText('Test Broker')
  await editor.getByRole('button', { name: 'Vazgeç', exact: true }).click()
  const logged = page.waitForResponse(response => response.url().endsWith('/rest/v1/hata_kayitlari') && response.request().method() === 'POST')
  await page.evaluate(() => {
    const error = new Error('Tarayıcı hata kayıt testi')
    for (let i = 0; i < 3; i++) window.dispatchEvent(new ErrorEvent('error', { error }))
  })
  expect((await logged).status()).toBe(201)
  await page.goto('/sistem-hatalari')
  const logs = page.locator('#sistem-hatalari')
  await expect(async () => {
    await page.reload()
    await expect(logs.getByText('Tarayıcı hata kayıt testi', { exact: true })).toHaveCount(1, { timeout: 1000 })
  }).toPass({ timeout: 10_000 })

  await page.goto('/pano')
  await expect(page.getByRole('heading', { name: 'Pano' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Son 20 gösterim' })).toBeVisible()
  await page.getByRole('link', { name: 'Kayıtları aç' }).click()
  await expect(page.getByRole('heading', { name: 'Sistem hataları' })).toBeVisible()
  page.once('dialog', dialog => dialog.accept())
  await logs.getByRole('button', { name: 'Temizle' }).click()
  await expect(logs.getByText('Hata kaydı yok.')).toBeVisible()

  await page.goto('/ayarlar')
  await expect(page.getByText(/^Uygulama sürümü [0-9a-f]{7,}$/)).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Hepsini indir (.xlsx)' }).click()
  const workbook = await download
  expect(workbook.suggestedFilename()).toMatch(/^KolayTapu_Hepsi_\d{4}-\d{2}-\d{2}\.xlsx$/)
  const zip = new ZipReader(new Uint8ArrayReader(await readFile((await workbook.path())!)))
  try {
    const entry = (await zip.getEntries()).find(file => file.filename === 'xl/workbook.xml')
    if (!entry || entry.directory) throw new Error('Excel çalışma kitabı bulunamadı.')
    const xml = await entry.getData(new TextWriter())
    expect(xml).toContain('name="Giderler"')
    expect(xml).toContain('name="Düzenli ödemeler"')
  } finally {
    await zip.close()
  }
})

test('danışman görev ekler, takvim dosyasını indirir, yarına erteler ve tamamlar', async ({ page }) => {
  await signIn(page, 'danisman-b@example.test')
  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
  await expect(page.getByText('Daire dosyasını hazırla', { exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: 'Ana menü' }).getByRole('link', { name: /Görevler/ }).click()
  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()

  await page.getByRole('button', { name: '+ Görev', exact: true }).click()
  const editor = page.getByRole('dialog', { name: 'Görev ekle' })
  await expect(editor.getByLabel('Kime')).toHaveValue('Danışman B')
  await expect(editor.getByLabel('Kime')).not.toBeEditable()
  const today = await editor.getByLabel('Tarih', { exact: true }).inputValue()
  const tomorrow = shiftDay(today, 1)
  const title = 'Takvim için görev'
  await editor.getByLabel('Başlık', { exact: true }).fill(title)
  await editor.getByLabel('Saat (isteğe bağlı)').fill('14:30')
  await editor.locator('select[name="hatirlat"]').selectOption('15')
  await editor.getByLabel('Not', { exact: true }).fill('Belgeleri hazırla')
  await editor.getByRole('button', { name: 'Kaydet', exact: true }).click()
  const upcoming = page.getByRole('region', { name: /^Yarın ·/ })
  const row = page.getByRole('listitem').filter({ hasText: title })
  await expect(row).toBeVisible()

  await row.getByRole('link', { name: new RegExp(title) }).click()
  await expect(page.getByRole('heading', { name: 'Görevi düzenle' })).toBeVisible()
  const calendarPath = '**/storage/v1/object/takvim/*/*.ics'
  const calendarButton = page.getByRole('button', { name: 'iPhone takvimime ekle' })
  await page.route(calendarPath, async route => {
    await expect(page.getByRole('button', { name: 'Hazırlanıyor…' })).toBeDisabled()
    await route.fulfill({ status: 503, json: { message: 'Storage unavailable' } })
  }, { times: 1 })
  await calendarButton.click()
  await expect(page.getByRole('alert')).toContainText('Takvim dosyası hazırlanamadı.')
  await expect(page.getByRole('link', { name: "Google Takvim'e ekle" })).toHaveAttribute('href', /^https:\/\/calendar.google.com\//)

  await page.clock.install()
  let releaseUpload!: () => void
  const stalled = new Promise<void>(resolve => { releaseUpload = resolve })
  await page.route(calendarPath, async route => {
    await stalled
    await route.abort()
  }, { times: 1 })
  try {
    await calendarButton.click()
    await expect(page.getByRole('button', { name: 'Hazırlanıyor…' })).toBeDisabled()
    await page.clock.fastForward(15_000)
    await expect(page.getByRole('alert')).toContainText('Takvim dosyası zamanında hazırlanamadı.')
    await expect(calendarButton).toBeEnabled()
  } finally {
    releaseUpload()
  }

  const signing = page.waitForRequest(request => request.method() === 'POST' &&
    request.url().includes('/storage/v1/object/sign/takvim/'))
  await calendarButton.click()
  expect((await signing).postDataJSON()).toMatchObject({ expiresIn: 600 })
  const open = page.getByRole('link', { name: 'Takvimde aç', exact: true })
  await expect(open).toBeVisible()
  await expect(open).toHaveAttribute('target', '_blank')
  await expect(open).toHaveAttribute('rel', 'noopener')
  await expect(page.getByRole('button', { name: 'Hazırlanıyor…' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: "Google Takvim'e ekle" })).toBeVisible()
  await expect(open).toHaveAttribute('href', /^https?:\/\//)
  const url = new URL((await open.getAttribute('href'))!)
  expect(url.pathname).toMatch(/^\/storage\/v1\/object\/sign\/takvim\/00000000-0000-4000-8000-000000000003\/[\da-f-]+\.ics$/)
  expect(url.searchParams.get('token')).toBeTruthy()
  expect(url.searchParams.has('download')).toBe(false)
  const context = page.context()
  let clicked!: () => void
  const navigation = new Promise<void>(resolve => { clicked = resolve })
  await context.route(url.href, async route => {
    await route.continue()
    clicked()
  }, { times: 1 })
  await open.click()
  await navigation
  const response = await page.request.get(url.href)
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toMatch(/^text\/calendar\b/i)
  const ics = await response.text()
  expect(ics).toContain('DTSTART;TZID=Europe/Istanbul:' + today.replaceAll('-', '') + 'T143000')
  expect(ics).toContain('TRIGGER:-PT15M')
  expect(ics).toContain('DESCRIPTION:Belgeleri hazırla')

  await page.getByRole('button', { name: 'Yarına ertele' }).click()
  await expect(upcoming.getByRole('listitem').filter({ hasText: title })).toBeVisible()
  await page.getByRole('button', { name: 'Aylık görev takvimini aç' }).click()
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

  await row.getByRole('link', { name: new RegExp(title) }).click()
  await page.getByRole('button', { name: 'Sil', exact: true }).click()
  await page.getByRole('dialog', { name: 'Görevi sil' }).getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(row).toHaveCount(0)
})

test('yarına eklenen açık görev açılış ekranının Yarın bölümünde bulunur', async ({ page }) => {
  const tomorrow = day(1)
  await signIn(page, 'danisman-b@example.test')
  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()

  const upcoming = page.getByRole('region', { name: /^Yarın ·/ })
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
  await page.reload()
  await expect(row).toContainText('09:30')
  await row.getByRole('link', { name: new RegExp(title) }).click()
  await expect(page.getByLabel('Tarih', { exact: true })).toHaveValue(tomorrow)
  await page.getByRole('button', { name: 'Sil', exact: true }).click()
  await page.getByRole('dialog', { name: 'Görevi sil' }).getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(upcoming.getByText('Yarın için görev yok')).toBeVisible()
})

test('açılışta hızlı görev eklenir, gösterimde görev yalnız istenirse oluşur', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await signIn(page, 'danisman-b@example.test')
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
  const nav = page.getByRole('navigation', { name: 'Ana menü' })
  await expect(nav.getByRole('link')).toHaveCount(5)
  const bar = (await nav.boundingBox())!
  expect(bar.y + bar.height).toBe(844)
  const title = '14:00 tapu randevusu'
  await page.getByRole('textbox', { name: /^Görev yaz/ }).fill(title)
  await page.getByRole('button', { name: 'Ekle', exact: true }).click()
  const quickTask = page.getByRole('listitem').filter({ hasText: title })
  await expect(quickTask.getByText('14:00', { exact: true })).toBeVisible()

  const client = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: session, error: loginError } = await client.auth.signInWithPassword({
    email: 'danisman-b@example.test', password,
  })
  expect(loginError).toBeNull()
  const customer = '00000000-0000-4000-8000-000000000012'
  const property = '00000000-0000-4000-8000-000000000021'
  const reminderTitle = 'Ofis Müşterisi – gösterim dönüşü (1 ev)'
  const relatedTasks = () => client.from('gorevler').select('baslik,tarih,saat,danisman_id,musteri_id,portfoy_id')
    .eq('musteri_id', customer).eq('baslik', reminderTitle)
  const initial = await relatedTasks()
  expect(initial.error).toBeNull()
  const firstCount = initial.data!.length

  async function saveShowing(remind: boolean) {
    await page.getByRole('link', { name: 'Gösterim', exact: true }).click()
    await page.getByRole('button', { name: 'Müşteri seç', exact: true }).click()
    await page.getByRole('dialog', { name: 'Müşteri seç' }).getByRole('button', { name: /Ofis Müşterisi/ }).click()
    await page.getByRole('button', { name: 'Portföy seç', exact: true }).click()
    await page.getByRole('dialog', { name: 'Ev seç' }).getByRole('button', { name: /Merkez Test Dairesi/ }).click()
    const toggle = page.getByRole('switch', { name: 'Görev olarak hatırlat' })
    await expect(toggle).not.toBeChecked()
    if (remind) {
      await toggle.check()
      await page.getByRole('radio', { name: 'Yarın', exact: true }).check()
    }
    await page.getByRole('radio', { name: 'Orta', exact: true }).check()
    await page.getByRole('radio', { name: 'Düşünüyor', exact: true }).check()
    await page.getByRole('button', { name: 'Gösterimi kaydet' }).click()
    await expect(page.getByRole('heading', { name: 'Gösterim kaydedildi' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'WhatsApp', exact: true })).toHaveClass(/secondary/)
    const showingId = new URL(page.url()).pathname.split('/')[2]
    const showing = await client.from('gosterimler').select('takip_tarihi').eq('id', showingId).single()
    expect(showing.error).toBeNull()
    expect(showing.data!.takip_tarihi).toBe(remind ? day(1) : null)
  }

  await saveShowing(false)
  expect((await relatedTasks()).data).toHaveLength(firstCount)
  const followUp = await client.from('musteriler').select('sonraki_takip').eq('id', customer).single()
  expect(followUp.error).toBeNull()
  expect(followUp.data!.sonraki_takip).toBeNull()
  await saveShowing(true)
  const after = await relatedTasks()
  expect(after.error).toBeNull()
  expect(after.data).toHaveLength(firstCount + 1)
  expect(after.data).toContainEqual({
    baslik: reminderTitle, tarih: day(1), saat: null, danisman_id: session.user!.id,
    musteri_id: customer, portfoy_id: property,
  })
  await page.getByRole('link', { name: 'Müşteriler', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Son gösterilen' })).toHaveAttribute('aria-current', 'page')
  const recent = page.getByRole('listitem').filter({ hasText: 'Ofis Müşterisi' })
  await expect(recent).toContainText('Merkez Test Dairesi · KT-')
  await expect(recent.getByRole('link', { name: 'Ara' })).toHaveAttribute('href', 'tel:+447700900012')
  const other = page.getByRole('listitem').filter({ hasText: 'Aranacak Müşteri' })
  await expect(other).toBeVisible()
  await expect(other.getByRole('link', { name: 'Ara', exact: true })).toHaveCount(0)
})

test('arsalar işlem türüne göre eklenir ve filtrelenir, ofis ekranları Menü’den açılır', async ({ page }) => {
  await signIn(page, 'broker@example.test')
  const nav = page.getByRole('navigation', { name: 'Ana menü' })
  await expect(nav.getByRole('link')).toHaveCount(5)
  const sidebar = (await nav.boundingBox())!
  expect(sidebar.x).toBe(0)
  expect(sidebar.height).toBe(page.viewportSize()!.height)
  await nav.getByRole('link', { name: 'Arsalar' }).click()
  await page.getByRole('link', { name: '+ Arsa ekle' }).click()
  const demand = '%30–35 arası, toplam 15 daire istiyor'
  await page.getByLabel('İstenen oran ve talepler').fill(demand)
  await page.getByLabel('Mahalle', { exact: true }).fill('Kat Karşılığı Test Mahallesi')
  await page.getByLabel('Arsa sahibi', { exact: true }).fill('Kat Karşılığı Test Sahibi')
  await page.getByRole('button', { name: 'Arsayı kaydet' }).click()
  await expect(page.getByRole('heading', { name: 'Kat Karşılığı Test Mahallesi' })).toBeVisible()
  await expect(page.getByText(demand, { exact: true })).toBeVisible()

  await nav.getByRole('link', { name: 'Arsalar' }).click()
  await page.getByRole('link', { name: '+ Arsa ekle' }).click()
  await page.getByRole('radio', { name: 'Satılık' }).check()
  await page.getByLabel('Mahalle', { exact: true }).fill('Satılık Test Mahallesi')
  await page.getByLabel('Arsa sahibi', { exact: true }).fill('Satılık Test Sahibi')
  await page.getByLabel('Satış fiyatı (TL)').fill('1250000')
  await expect(page.getByLabel('Satış fiyatı (TL)')).toHaveValue('1.250.000')
  await page.getByRole('button', { name: 'Arsayı kaydet' }).click()
  await expect(page.getByRole('heading', { name: 'Satılık Test Mahallesi' })).toBeVisible()

  await nav.getByRole('link', { name: 'Arsalar' }).click()
  const sale = page.getByRole('link', { name: /Satılık Test Mahallesi/ })
  const swap = page.getByRole('link', { name: /Kat Karşılığı Test Mahallesi/ })
  await expect(sale).toContainText('1.250.000')
  await expect(swap).toContainText(demand)
  await page.getByRole('radio', { name: 'Kat karşılığı', exact: true }).check()
  await expect(sale).toHaveCount(0)
  await expect(swap).toBeVisible()
  await page.getByRole('radio', { name: 'Satılık', exact: true }).check()
  await expect(swap).toHaveCount(0)
  await expect(sale).toBeVisible()

  for (const name of ['Portföyler', 'Takvim', 'Müteahhitler']) {
    await nav.getByRole('link', { name: 'Menü', exact: true }).click()
    await page.getByRole('link', { name, exact: true }).click()
    await expect(page.getByRole('heading', { name, exact: true, level: 1 })).toBeVisible()
  }
})

test('danışmanın satışı broker onayıyla kazanca geçer ve düzeltme gerekçesi görünür', async ({ page, browser }) => {
  const broker = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const login = await broker.auth.signInWithPassword({ email: 'broker@example.test', password })
  expect(login.error).toBeNull()
  test.setTimeout(60_000)
  const title = 'Onay Akışı Test Arsası'
  const { data: property, error } = await broker.from('portfoyler')
    .insert({ baslik: title, kategori: 'arsa', islem_tipi: 'satilik' }).select('id,portfoy_no').single()
  expect(error).toBeNull()
  const brokerPage = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.setViewportSize({ width: 390, height: 844 })

  try {
    await signIn(page, 'danisman-b@example.test')
    await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
    await page.goto('/satislar/yeni')
    await page.getByRole('button', { name: 'Portföy seç', exact: true }).click()
    await page.getByRole('dialog').getByRole('radio', { name: 'Tümü', exact: true }).check()
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(title) }).click()
    await page.getByRole('button', { name: /Ofis Müşterisi/ }).click()
    await page.getByLabel('Satış tutarı (TL)', { exact: true }).fill('200000')
    await page.getByLabel('Alıcı komisyonu (TL)', { exact: true }).fill('4000')
    await expect(page.getByLabel('Danışman payı (%)')).toHaveCount(0)
    const expectedDate = shiftDay(day(), 8)
    const postponedDate = shiftDay(expectedDate, 9)
    await page.getByLabel('Beklenen tapu tarihi', { exact: true }).fill(expectedDate)
    await page.getByRole('button', { name: 'Satışı kaydet' }).click()
    await expect(page.getByRole('heading', { name: 'Satış detayı' })).toBeVisible()
    await expect(page.getByText('Kazancınız onaydan sonra belirlenecek', { exact: true })).toBeVisible()
    await expectPrivateCommissions(page)
    await page.getByRole('link', { name: 'Düzenle', exact: true }).click()
    await expectPrivateCommissions(page)
    await page.getByLabel('Not', { exact: true }).fill('Kapora bilgisi güncellendi.')
    await page.getByRole('button', { name: 'Satışı kaydet' }).click()
    await expect(page.getByText('Kapora bilgisi güncellendi.')).toBeVisible()
    await page.goto('/satislar')
    await expect(page.getByRole('heading', { name: 'Satış ve kiralama' })).toBeVisible()
    await expect(page.getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await expectPrivateCommissions(page)
    await page.goto('/')
    await page.getByText('Bugünkü ofis işleri', { exact: true }).click()
    await expect(page.getByText('Kazancınız', { exact: true })).toBeVisible()
    await expectPrivateCommissions(page)
    await page.goto('/ayarlar')
    await expect(page.getByRole('heading', { name: 'Ayarlar' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Hepsini indir (.xlsx)' })).toHaveCount(0)
    await page.goto('/menu')
    await page.getByRole('link', { name: /Kazançlarım · Bu ay/ }).click()
    const pending = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Onay bekleyen', exact: true }) })
    await expect(pending.getByRole('link', { name: new RegExp(title) })).toBeVisible()

    await signIn(brokerPage, 'broker@example.test')
    await expect(brokerPage.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
    await brokerPage.goto('/kazanclarim')
    await expect(brokerPage.getByRole('combobox', { name: /^Danışman/ })).toHaveValue('mine')
    await expect(brokerPage.locator('.earnings-summary')).toContainText(/Ofis payı ₺.* · Danışmanlık ₺/)
    const earned = await brokerPage.locator('.earnings-total').innerText()
    await brokerPage.goto('/menu')
    await brokerPage.getByRole('link', { name: /Onay bekleyenler \d+/ }).click()
    await brokerPage.getByRole('link', { name: new RegExp(title) }).click()
    await brokerPage.getByLabel('Satıcı komisyonu (TL)', { exact: true }).fill('1000')
    await brokerPage.getByLabel('Danışman payı (%)').fill('40')
    await expect(brokerPage.getByText('₺2.000', { exact: true })).toBeVisible()
    await brokerPage.getByRole('button', { name: 'Onayla' }).click()
    await expect(brokerPage.getByRole('heading', { name: 'Satış detayı' })).toBeVisible()

    await expect(brokerPage.getByText('Ofis payı', { exact: true })).toBeVisible()
    await expect(brokerPage.getByText('Toplam komisyon', { exact: true })).toBeVisible()
    await page.reload()
    await expect(page.locator('.earnings-total')).toHaveText('₺0')
    await expect(page.getByRole('heading', { name: 'Beklenen kazanç', exact: true })).toBeVisible()
    await expect(page.getByText(/₺2.000 bekleniyor/)).toBeVisible()
    await brokerPage.goto('/kazanclarim')
    await expect(brokerPage.locator('.earnings-total')).toHaveText(earned)
    const waiting = brokerPage.locator('section.panel').filter({ hasText: 'Bekleyen satışlar' })
    await expect(waiting.getByRole('link', { name: new RegExp(title) })).toBeVisible()
    await expect(waiting).toContainText('₺3.000 bekleniyor')
    await expectPrivateCommissions(page)
    const calendar = (date: string) => '/takvim?gorunum=gun&gun=' + date
    const tapu = 'Tapu · ' + property?.portfoy_no
    await page.goto(calendar(expectedDate))
    await expect(page.getByText(tapu, { exact: false })).toBeVisible()
    await page.getByRole('button', { name: 'Ay', exact: true }).click()
    await expect(page.locator('.calendar-cell[aria-pressed="true"]')).toHaveAccessibleName(/Beklenen işlem/)
    await expectNoHorizontalOverflow(page)
    await page.getByRole('button', { name: 'Gün', exact: true }).click()
    await brokerPage.goto('/tahsilat-bekleyenler')
    await brokerPage.getByRole('link', { name: new RegExp(title) }).click()
    await expectNoHorizontalOverflow(brokerPage)
    await brokerPage.getByRole('button', { name: 'Ertele', exact: true }).click()
    await expectNoHorizontalOverflow(brokerPage)
    await brokerPage.getByLabel('Yeni beklenen tarih').fill(postponedDate)
    await brokerPage.getByRole('button', { name: 'Ertelemeyi kaydet' }).click()
    await expect(brokerPage.getByRole('heading', { name: 'Tahsilat bekleyenler' })).toBeVisible()
    await page.reload()
    await expect(page.getByText(tapu, { exact: false })).toHaveCount(0)
    await page.goto(calendar(postponedDate))
    await expect(page.getByText(tapu, { exact: false })).toBeVisible()
    await brokerPage.getByRole('link', { name: new RegExp(title) }).click()
    await brokerPage.getByRole('button', { name: 'Tahsil edildi', exact: true }).click()
    await expect(brokerPage.getByRole('heading', { name: 'Satış detayı' })).toBeVisible()
    await page.goto('/kazanclarim')
    const saleUrl = brokerPage.url()
    await brokerPage.goto('/kazanclarim')
    const prior = Number(earned.replace(/[^0-9]/g, ''))
    await expect(brokerPage.locator('.earnings-total')).toHaveText('₺' + (prior + 3000).toLocaleString('tr-TR'))
    await expect(waiting).toContainText('Beklenen işlem yok.')
    await expect(brokerPage.locator('#monthly-sales')).toContainText('₺3.000')
    await brokerPage.goto(saleUrl)
    await expect(page.getByText('Beklenen işlem yok.')).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await page.reload()
    await expect(page.locator('.earnings-total')).toHaveText('₺2.000')
    await expectPrivateCommissions(page)
    await expect(pending.getByRole('link', { name: new RegExp(title) })).toHaveCount(0)
    const sale = page.getByRole('link', { name: title, exact: true })
    await expect(sale).toBeVisible()
    await sale.click()
    await expect(page.getByText('Kazancınız ₺2.000', { exact: true })).toBeVisible()
    await expectPrivateCommissions(page)
    await expect(page.getByRole('link', { name: /^(Düzenle|Düzelt)$/ })).toHaveCount(0)

    await brokerPage.getByRole('link', { name: 'Düzelt', exact: true }).click()
    await brokerPage.getByLabel('Satıcı komisyonu (TL)', { exact: true }).fill('2000')
    await brokerPage.getByLabel('Gerekçe').fill('Komisyon mutabakatı güncellendi.')
    await brokerPage.getByRole('button', { name: 'Düzeltmeyi kaydet' }).click()
    await expect(brokerPage.getByText('Düzeltildi', { exact: true })).toBeVisible()

    await page.goto('/kazanclarim')
    await expect(page.locator('.earnings-total')).toHaveText('₺2.400')
    await page.getByText('Düzeltildi', { exact: true }).click()
    await expect(page.getByText('Komisyon mutabakatı güncellendi.', { exact: true })).toBeVisible()
    await expect(page.getByText('Kazancınız · ₺2.000 → ₺2.400')).toBeVisible()
    await expectPrivateCommissions(page)
  } finally {
    await brokerPage.close()
    if (property) await broker.from('portfoyler').delete().eq('id', property.id)
  }
})


async function expectPrivateCommissions(page: Page) {
  const fields = /Ofis payı|Toplam komisyon|Alıcı komisyonu|Satıcı komisyonu|Kiracı komisyonu|Mal sahibi komisyonu|Danışman payı/
  await expect(page.getByText(fields)).toHaveCount(0)
  await expect(page.getByLabel(fields)).toHaveCount(0)
}

test('danışman kiralama girer, broker onaylar ve kira kazancı dönemde görünür', async ({ page, browser }) => {
  const broker = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  expect((await broker.auth.signInWithPassword({ email: 'broker@example.test', password })).error).toBeNull()
  const title = 'Kiralama Akışı Test Dairesi'
  const { data: property, error } = await broker.from('portfoyler')
    .insert({ baslik: title, kategori: 'konut', islem_tipi: 'kiralik' }).select('id,portfoy_no').single()
  expect(error).toBeNull()
  const brokerPage = await browser.newPage()

  try {
    await signIn(page, 'danisman-b@example.test')
    await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
    await page.goto('/satislar/yeni')
    await page.getByRole('radio', { name: 'Kiralama', exact: true }).check()
    await page.getByRole('button', { name: 'Portföy seç', exact: true }).click()
    await page.getByRole('dialog').getByRole('radio', { name: 'Tümü', exact: true }).check()
    await page.getByRole('dialog').getByRole('button', { name: new RegExp(title) }).click()
    await page.getByRole('button', { name: /Ofis Müşterisi/ }).click()
    await page.getByLabel('Aylık kira (TL)', { exact: true }).fill('12000')
    await page.getByLabel('Kiracı komisyonu (TL)', { exact: true }).fill('7500')
    await page.getByLabel('Beklenen sözleşme tarihi').fill(day())
    await expect(page.getByLabel('Tapu tarihi')).toHaveCount(0)
    await page.getByRole('button', { name: 'Kiralamayı kaydet' }).click()
    await expect(page.getByRole('heading', { name: 'Kiralama detayı' })).toBeVisible()
    await expectPrivateCommissions(page)

    await signIn(brokerPage, 'broker@example.test')
    await expect(brokerPage.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
    await brokerPage.goto('/onay-bekleyenler')
    await brokerPage.getByRole('link', { name: new RegExp(title + '.*Kiralama') }).click()
    await expect(brokerPage.getByRole('heading', { name: 'Kiralamayı onayla' })).toBeVisible()
    await expect(brokerPage.getByLabel('Aylık kira (TL)', { exact: true })).toHaveValue('12000')
    await expect(brokerPage.getByLabel('Beklenen sözleşme tarihi')).toHaveValue(day())
    await brokerPage.getByLabel('Danışman payı (%)').fill('40')
    await brokerPage.getByRole('button', { name: 'Onayla' }).click()
    await expect(brokerPage.getByRole('heading', { name: 'Kiralama detayı' })).toBeVisible()

    await brokerPage.goto('/')
    await brokerPage.getByRole('link', { name: /Tahsilat kontrolü/ }).click()
    await brokerPage.getByRole('button', { name: 'Tahsil edildi', exact: true }).click()
    await expect(brokerPage.getByRole('heading', { name: 'Kiralama detayı' })).toBeVisible()
    await page.goto('/kazanclarim')
    await expect(page.getByText('Satıştan ₺0 · Kiralamadan ₺3.000', { exact: true })).toBeVisible()
    await expect(page.getByText('Kiralama · Kazancınız ₺3.000', { exact: true })).toBeVisible()
    await expectPrivateCommissions(page)
    await page.getByRole('link', { name: title, exact: true }).click()
    await expect(page.getByText('Kazancınız ₺3.000', { exact: true })).toBeVisible()

    await page.goto('/ayarlar')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Satış ve kiralamamı indir (.xlsx)' }).click()
    expect((await download).suggestedFilename()).toMatch(/^KolayTapu_Satis_ve_Kiralama_\d{4}-\d{2}-\d{2}\.xlsx$/)
    await expectPrivateCommissions(page)

    await brokerPage.goto('/pano')
    await expect(brokerPage.getByRole('columnheader', { name: 'Satış adedi' })).toBeVisible()
    await expect(brokerPage.getByRole('columnheader', { name: 'Kiralama adedi' })).toBeVisible()
  } finally {
    await brokerPage.close()
    if (property) await broker.from('portfoyler').delete().eq('id', property.id)
  }
})


test('gösterim portföy seçicisi danışman, arama ve fiyat tercihlerini uygular', async ({ page }) => {
  const broker = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  expect((await broker.auth.signInWithPassword({ email: 'broker@example.test', password })).error).toBeNull()
  const advisorA = '00000000-0000-4000-8000-000000000002'
  const advisorB = '00000000-0000-4000-8000-000000000003'
  const low = 'Seçici Uygun Daire'
  const high = 'Seçici Yüksek Daire'
  const unpriced = 'Seçici Fiyatsız Daire'
  const own = 'Seçici Kendi Dairesi'
  const sold = 'Seçici Satılan Daire'
  const neighborhood = 'İstiklal ' + crypto.randomUUID()
  const fixture = { kategori: 'konut', islem_tipi: 'satilik', durum: 'aktif', mahalle: neighborhood, sorumlu_id: advisorA }
  const { data, error } = await broker.from('portfoyler').insert([
    { ...fixture, baslik: high, fiyat: 750000 },
    { ...fixture, baslik: low, fiyat: 250000 },
    { ...fixture, baslik: unpriced, fiyat: null },
    { ...fixture, baslik: sold, durum: 'satildi', fiyat: 100000 },
    { ...fixture, baslik: own, sorumlu_id: advisorB, fiyat: 450000 },
  ]).select('id,portfoy_no,baslik')
  expect(error).toBeNull()
  const listingNo = (title: string) => data!.find(row => row.baslik === title)!.portfoy_no

  try {
    await signIn(page, 'danisman-b@example.test')
    await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
    await page.goto('/gosterim/yeni')
    const picker = page.getByRole('dialog', { name: 'Ev seç' })
    const openPicker = () => page.getByRole('button', { name: 'Portföy seç', exact: true }).click()
    await openPicker()
    await expect(picker.getByRole('radio', { name: 'Danışman B', exact: true })).toBeChecked()
    await expect(picker.getByRole('button', { name: new RegExp(listingNo(own)) })).toBeVisible()
    await expect(picker.getByRole('button', { name: new RegExp(listingNo(low)) })).toHaveCount(0)

    await picker.getByRole('radio', { name: 'Danışman A', exact: true }).check()
    const search = picker.getByRole('searchbox')
    await search.fill(neighborhood.toLocaleLowerCase('tr-TR'))
    const titles = picker.locator('.showing-property-option strong')
    await picker.getByRole('button', { name: /^Sırala/ }).click()
    await picker.getByRole('button', { name: 'Fiyat artan', exact: true }).click()
    await expect(titles).toHaveText([low, high, unpriced])
    await picker.getByRole('button', { name: /^Sırala/ }).click()
    await expect(picker.getByRole('button', { name: 'Fiyat artan', pressed: true })).toBeVisible()
    await picker.getByRole('button', { name: 'Fiyat azalan', exact: true }).click()
    await expect(titles).toHaveText([high, low, unpriced])
    await picker.getByRole('switch', { name: 'Satılanları da göster' }).check()
    await expect(titles).toHaveText([high, low, unpriced, sold])
    await search.fill(listingNo(low).toLowerCase())
    await expect(titles).toHaveText([low])

    await page.reload()
    await openPicker()
    await expect(picker.getByRole('radio', { name: 'Danışman A', exact: true })).toBeChecked()
    await expect(picker.getByRole('button', { name: 'Sırala · Fiyat ↓', exact: true })).toBeVisible()
    await search.fill(neighborhood)
    await expect(titles).toHaveText([high, low, unpriced])
    await picker.getByRole('button', { name: new RegExp(listingNo(high)) }).click()
    await expect(picker).toBeHidden()
    const selection = page.locator('section').filter({
      has: page.getByRole('heading', { name: 'Gösterilen ev', exact: true }),
    })
    await expect(selection.getByText(high, { exact: true })).toBeVisible()
    await expect(selection).toContainText(listingNo(high))
  } finally {
    if (data) expect((await broker.from('portfoyler').delete().in('id', data.map(row => row.id))).error).toBeNull()
  }
})

test.describe('mobil seçim pencereleri', () => {
  test.use({ isMobile: true, hasTouch: true })

  for (const viewport of [{ width: 390, height: 844 }, { width: 375, height: 667 }]) {
    test(`portföy listesi ${viewport.width}×${viewport.height} ekranda bağımsız kayar`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const broker = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
      expect((await broker.auth.signInWithPassword({ email: 'broker@example.test', password })).error).toBeNull()
      const fixture = crypto.randomUUID()
      const coverPath = fixture + '.jpg'
      const brokerId = '00000000-0000-4000-8000-000000000001'
      const listing = await broker.from('sahibinden_ilanlar').insert({
        kaynak_kodu: fixture, baslik: 'Mobil test için tek satıra sığmayan uzun portföy başlığı',
        kapak_yolu: coverPath, danisman_adi: 'Test Broker', fiyat: 0, adres: 'Kırklareli / Lüleburgaz / ' + fixture,
      }).select('id').single()
      expect(listing.error).toBeNull()

      try {
        const rows = Array.from({ length: 19 }, (_, index) => ({
          baslik: 'Mobil test için uzun portföy başlığı ' + (index + 1),
          kategori: 'konut', islem_tipi: 'satilik', durum: 'aktif', fiyat: index + 1, mahalle: fixture,
          sorumlu_id: brokerId,
        }))
        expect((await broker.from('portfoyler').insert(rows)).error).toBeNull()
        await page.route('**/storage/v1/object/public/**/' + coverPath, route => route.fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="#78736b"/></svg>',
        }))
        await signIn(page, 'broker@example.test')
        await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
        await page.goto('/gosterim/yeni')
        await page.getByText('+ Ayrıntılar', { exact: true }).click()
        await page.evaluate(() => window.scrollTo(0, 100))
        const openPicker = page.getByRole('button', { name: 'Portföy seç', exact: true })
        await openPicker.scrollIntoViewIfNeeded()
        const pageScroll = await page.evaluate(() => window.scrollY)
        expect(pageScroll).toBeGreaterThan(0)

        const background = page.locator('main h1')
        const backgroundTop = await background.evaluate(element => element.getBoundingClientRect().top)
        await openPicker.click()
        const picker = page.getByRole('dialog', { name: 'Ev seç' })
        const search = picker.getByRole('searchbox')
        await search.fill(fixture)
        const list = picker.locator('.selection-sheet-scroll')
        const sort = picker.getByRole('button', { name: /^Sırala/ })
        await sort.click()
        await picker.getByRole('button', { name: 'Fiyat azalan', exact: true }).click()
        await expect(list.getByRole('listitem').first()).toContainText('portföy başlığı 19')
        await expect(sort).toHaveAccessibleName('Sırala · Fiyat ↓')
        await sort.click()
        await expect(picker.getByRole('group', { name: 'Sıralama seçenekleri' })).toBeVisible()
        expect(await picker.evaluate(dialog => dialog.scrollWidth - dialog.clientWidth)).toBeLessThanOrEqual(0)
        await picker.getByRole('button', { name: 'Fiyat artan', exact: true }).click()
        await expect(list.getByRole('listitem')).toHaveCount(20)
        await expect(picker.getByRole('radio', { name: 'Test Broker', exact: true })).toBeChecked()
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
        expect(await picker.evaluate(dialog => dialog.scrollWidth - dialog.clientWidth)).toBeLessThanOrEqual(0)
        const sheetBounds = (await picker.boundingBox())!
        const listBounds = (await list.boundingBox())!
        expect(listBounds.y - sheetBounds.y).toBeLessThanOrEqual(160)
        expect(sheetBounds.y + sheetBounds.height).toBeCloseTo(viewport.height, 0)
        const cover = list.locator('.property-cover img').first()
        await expect(cover).toBeVisible()
        await expect.poll(() => cover.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1200)
        const size = (await cover.boundingBox())!
        expect(size.width).toBeLessThanOrEqual(64)
        expect(size.height).toBeLessThanOrEqual(48)

        const searchTop = (await search.boundingBox())!.y
        await list.hover()
        await page.mouse.wheel(0, 430)
        await expect.poll(() => list.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
        expect((await search.boundingBox())!.y).toBe(searchTop)
        await page.mouse.move(4, 5)
        await page.mouse.wheel(0, 700)
        await expect(page.locator('body')).toHaveCSS('position', 'fixed')
        expect(await background.evaluate(element => element.getBoundingClientRect().top)).toBeCloseTo(backgroundTop)
        await picker.getByRole('button', { name: 'Kapat', exact: true }).click()
        await expect(picker).toBeHidden()
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(pageScroll)
      } finally {
        expect((await broker.from('portfoyler').delete().eq('mahalle', fixture)).error).toBeNull()
        expect((await broker.from('sahibinden_ilanlar').delete().eq('id', listing.data!.id)).error).toBeNull()
      }
    })
  }
})

test.describe('390 px ana sayfalar', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

  test('ana sayfalarda yatay taşma yok', async ({ page }) => {
    test.setTimeout(60_000)
    await signIn(page, 'broker@example.test')
    await expect(page.getByRole('heading', { name: 'Görevler', exact: true })).toBeVisible()
    const routes = [
      ['/', 'Görevler'], ['/gorevler', 'Görevler'], ['/gosterim/yeni', 'Gösterim ekle'],
      ['/musteriler', 'Müşteriler'], ['/arsalar', 'Arsalar'], ['/menu', 'Menü'],
      ['/portfoyler', 'Portföyler'], ['/takvim', 'Takvim'], ['/muteahhitler', 'Müteahhitler'],
      ['/ilanlar', 'Sahibinden İlanları'], ['/kazanclarim', 'Kazançlarım'], ['/pano', 'Pano'],
      ['/satislar', 'Satış ve kiralama'], ['/onay-bekleyenler', 'Onay bekleyenler'],
      ['/tahsilat-bekleyenler', 'Tahsilat bekleyenler'], ['/giderler', 'Ofis giderleri'], ['/sistem-hatalari', 'Sistem hataları'], ['/ayarlar', 'Ayarlar'],
    ]
    for (const [path, title] of routes) {
      await test.step(path, async () => {
        await page.goto(path)
        await expect(page.getByRole('heading', { name: title, exact: true, level: 1 })).toBeVisible()
        await expect(page.getByRole('status').filter({ hasText: /yükleniyor/i })).toHaveCount(0)
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path)
          .toBeLessThanOrEqual(0)
      })
    }
  })
})


test.describe('iPhone standalone takvim bağlantısı', () => {
  const { userAgent, viewport } = devices['iPhone 13']
  test.use({ userAgent, viewport, isMobile: true, hasTouch: true })

  test('Safari şemasını kullanır ve imzalı adresi panoya kopyalar', async ({ page, context }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true })
    })
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await signIn(page, 'danisman-b@example.test')
    await page.getByRole('link', { name: /Daire dosyasını hazırla/ }).click()
    await page.getByRole('button', { name: 'iPhone takvimime ekle' }).click()
    const open = page.getByRole('link', { name: 'Takvimde aç', exact: true })
    await expect(open).toHaveAttribute('href', /^x-safari-https?:\/\//)
    await expect(page.getByText("Safari açılır; çıkan ekranda Ekle'ye dokunun.", { exact: true })).toBeVisible()
    const signedUrl = (await open.getAttribute('href'))!.slice('x-safari-'.length)
    expect(new URL(signedUrl).searchParams.get('token')).toBeTruthy()

    await page.getByRole('button', { name: 'Bağlantıyı kopyala' }).click()
    await expect(page.getByText(/Bağlantı kopyalandı/)).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(signedUrl)

    const response = await page.request.get(signedUrl)
    expect(response.ok()).toBe(true)
    expect(response.headers()['content-type']).toMatch(/^text\/calendar\b/i)
  })
})

test.describe('çoklu gösterim ve rapor', () => {
  test.use({ isMobile: true, hasTouch: true })

  for (const viewport of [{ width: 390, height: 844 }, { width: 375, height: 667 }, { width: 1280, height: 844 }]) {
    test(`üç ev aynı ziyarette kaydedilir ve ${viewport.width}×${viewport.height} ekranda taşmaz`, async ({ page }) => {
      test.setTimeout(60000)
      await page.setViewportSize(viewport)
      const broker = createClient(process.env.VITE_SUPABASE_URL!, process.env.VITE_SUPABASE_ANON_KEY!, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
      const { data: login, error: loginError } = await broker.auth.signInWithPassword({ email: 'broker@example.test', password })
      expect(loginError).toBeNull()
      const advisorId = login.user!.id
      const search = crypto.randomUUID()
      const customerName = 'Muammer Bey'
      const outsideAddress = 'Park Caddesi, 9 numaralı ev'
      const titles = ['Bahçe Katı Uzun Portföy Başlığı', 'Kaldırılacak Ev', 'Çatı Katı']
      const { data: customer, error: customerError } = await broker.from('musteriler').insert({
        ad_soyad: customerName, telefon: '5550440' + String(viewport.width).slice(-3), danisman_id: advisorId,
      }).select('id').single()
      expect(customerError).toBeNull()
      let properties: { id: string; baslik: string }[] = []
      try {
        const { data, error } = await broker.from('portfoyler').insert(titles.map(baslik => ({
          baslik, kategori: 'konut', islem_tipi: 'satilik', sorumlu_id: advisorId, mahalle: search, fiyat: 1250000,
        }))).select('id,baslik')
        expect(error).toBeNull()
        properties = data!
        await signIn(page, 'broker@example.test')
        await page.goto('/gosterim/yeni')
        await page.getByRole('button', { name: 'Müşteri seç', exact: true }).click()
        await page.getByRole('dialog', { name: 'Müşteri seç' }).getByRole('button', { name: /Muammer Bey/ }).click()
        const picker = page.getByRole('dialog', { name: 'Ev seç' })
        const add = page.getByRole('button', { name: '+ Başka ev ekle' })
        const option = (name: string) => picker.getByRole('button', { name: new RegExp(name) })
        const checkOverflow = async () => expect(await page.evaluate(() =>
          document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0)
        const cards = page.locator('.showing-home')
        const chooseInterest = (index: number, name: string) => cards.nth(index).getByRole('radio', { name, exact: true }).check()
        const chooseResult = (index: number, name: string) => cards.nth(index).getByRole('radio', { name, exact: true }).check()

        await page.getByRole('button', { name: 'Portföy seç', exact: true }).click()
        await picker.getByRole('searchbox').fill(search)
        await option(titles[0]).click()
        await expect(page.getByRole('button', { name: 'Gösterimi kaydet', exact: true })).toBeVisible()
        const cover = (await cards.first().locator('.property-cover').boundingBox())!
        expect([cover.width, cover.height]).toEqual([64, 48])
        await chooseInterest(0, 'İyi')
        await chooseResult(0, 'Beğendi')

        await add.click()
        await picker.getByRole('searchbox').fill(search)
        await expect(option(titles[0])).toBeDisabled()
        await expect(option(titles[0])).toContainText('Seçili')
        expect(await picker.evaluate(dialog => dialog.scrollWidth - dialog.clientWidth)).toBeLessThanOrEqual(0)
        await option(titles[1]).click()
        await expect(page.getByRole('button', { name: '2 gösterimi kaydet' })).toBeVisible()
        await expect(cards.nth(1).locator('input:checked')).toHaveCount(0)
        await page.getByRole('button', { name: '2 gösterimi kaydet' }).click()
        await expect(cards.nth(1)).toHaveAttribute('data-invalid', 'true')
        await expect(cards.first()).toHaveAttribute('data-invalid', 'false')
        await cards.nth(1).getByRole('button', { name: 'Kaldır · ' + titles[1] }).click()
        await expect(cards).toHaveCount(1)

        await add.click()
        await picker.getByRole('searchbox').fill(search)
        await option(titles[2]).click()
        await chooseInterest(1, 'Az')
        await chooseResult(1, 'Düşünüyor')
        await add.click()
        await picker.getByRole('button', { name: 'Ofis dışı ev', exact: true }).click()
        await cards.nth(2).getByLabel('Ofis dışı adres').fill(outsideAddress)
        await chooseInterest(2, 'Çok')
        await chooseResult(2, 'Teklif verdi')
        await cards.nth(2).getByLabel('Teklif tutarı (TL)').fill('1250000')
        await expect(page.getByRole('switch', { name: 'Görev olarak hatırlat' })).not.toBeChecked()
        await page.getByText('+ Ayrıntılar', { exact: true }).click()
        const date = '2045-05-' + (viewport.width === 390 ? '09' : '10')
        await page.getByLabel('Gösterim tarihi ve saati (Türkiye)').fill(date + 'T14:25')
        await checkOverflow()
        await page.getByRole('button', { name: '3 gösterimi kaydet' }).click()
        await expect(page.getByRole('heading', { name: '3 gösterim kaydedildi' })).toBeVisible()

        await page.reload()
        await page.getByRole('button', { name: 'WhatsApp', exact: true }).click()
        await page.getByRole('button', { name: 'Gösterim sonrası', exact: true }).click()
        await expect(page.getByRole('textbox', { name: 'Mesaj', exact: true })).toHaveValue(new RegExp(titles[0] + ', ' + titles[2] + ' ve ' + outsideAddress))

        const title = customerName + ' · 3 ev'
        await page.goto('/takvim?gun=' + date + '&gorunum=gun')
        await expect(page.getByText(outsideAddress, { exact: true })).toBeHidden()
        await page.getByText(title, { exact: true }).click()
        await expect(page.getByText(outsideAddress, { exact: true })).toBeVisible()
        await expect(page.getByText(titles[1], { exact: true })).toHaveCount(0)
        await expect(page.getByLabel('Gün özeti').locator('dt').getByText('Gösterim', { exact: true }).locator('xpath=following-sibling::dd')).toHaveText('3')
        await checkOverflow()

        await page.goto('/musteriler/' + customer!.id)
        await expect(page.getByText(outsideAddress, { exact: true })).toBeHidden()
        await page.getByText(title, { exact: true }).click()
        await expect(page.getByText(outsideAddress, { exact: true })).toBeVisible()
        await checkOverflow()

        await page.goto('/raporlar/gosterim')
        const radio = (name: string) => page.getByRole('radio', { name, exact: true })
        await expect(radio(viewport.width <= 600 ? 'Liste' : 'Tablo')).toBeChecked()
        await radio('Özel').check()
        await page.getByLabel('Başlangıç', { exact: true }).fill(date)
        await page.getByLabel('Bitiş', { exact: true }).fill(shiftDay(date, 14))
        await expect(page.locator('dd')).toHaveText(['3', '1', '1', 'Test Broker'])
        await radio('Liste').check()
        await checkOverflow()
        await page.locator('.report-row').filter({ hasText: 'Test Broker' }).first().click()
        const sheet = page.getByRole('dialog')
        await expect(sheet.getByRole('link', { name: customerName })).toHaveAttribute('href', '/musteriler/' + customer!.id)
        await sheet.getByText('Kapat').click()
        await radio('Tablo').check()
        await checkOverflow()
        const row = page.getByRole('row').filter({ hasText: 'Test Broker' })
        await row.getByRole('button', { name: '3', exact: true }).first().click()
        await expect(sheet).toContainText('14:25')
        await expect(sheet).toContainText(customerName)
        for (const text of [titles[0], titles[2], outsideAddress]) await expect(sheet).toContainText(text)
        await expect(sheet.locator('.report-home')).toHaveCount(3)
        expect(await sheet.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
        await checkOverflow()
        await sheet.getByText('Kapat').click()
        await row.getByRole('button').last().click()
        await expect(sheet).toHaveAccessibleName(/Tüm dönem · 3 gösterim/)
        await sheet.getByText('Kapat').click()
        await page.locator('tfoot button').first().click()
        await expect(sheet).toHaveAccessibleName(/Tüm danışmanlar/)
        await sheet.getByText('Kapat').click()
        await checkOverflow()
        if (viewport.width === 1280) {
          const download = page.waitForEvent('download')
          await page.getByRole('button', { name: 'Excel’e aktar' }).click()
          const zip = new ZipReader(new Uint8ArrayReader(await readFile((await (await download).path())!)))
          try {
            const entry = (await zip.getEntries()).find(file => file.filename === 'xl/workbook.xml')
            if (!entry || entry.directory) throw new Error('Excel çalışma kitabı bulunamadı.')
            const xml = await entry.getData(new TextWriter())
            expect(xml).toContain('name="Gösterim raporu"')
            expect(xml).toContain('name="Gösterim detayları"')
          } finally {
            await zip.close()
          }
        }
      } finally {
        expect((await broker.from('musteriler').delete().eq('id', customer!.id)).error).toBeNull()
        if (properties.length) {
          expect((await broker.from('portfoyler').delete().in('id', properties.map(property => property.id))).error).toBeNull()
        }
      }
    })
  }
})
