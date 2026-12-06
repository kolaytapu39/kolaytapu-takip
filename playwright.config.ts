import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173'
const supabaseURL = new URL(process.env.VITE_SUPABASE_URL ?? 'http://127.0.0.1:54321')
if (!['127.0.0.1', 'localhost'].includes(supabaseURL.hostname)) {
  throw new Error('Playwright testleri yalnız yerel Supabase üzerinde çalışır.')
}

export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL,
    timezoneId: 'Europe/Istanbul',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
    env: { VITE_BASE: '/', VITE_SUPABASE_URL: supabaseURL.origin },
    url: baseURL,
    timeout: 120_000,
    stdout: 'pipe',
    stderr: 'pipe',
  },
})
