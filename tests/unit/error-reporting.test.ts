import { afterEach, expect, it, vi } from 'vitest'
import { makeErrorReporter } from '../../src/lib/error-reporting'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function setup() {
  vi.useFakeTimers()
  vi.stubGlobal('window', { location: { pathname: '/takvim' } })
  const storage = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => storage.get(key),
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  return vi.fn(async () => {})
}

it('aynı hata için bir dakika bekler ve Supabase kodunu kaydeder', () => {
  const write = setup()
  const report = makeErrorReporter(write)
  const error = { code: '42501', message: 'Erişim reddedildi' }
  report('advisor', 'calendarDay', error)
  vi.advanceTimersByTime(59_999)
  report('advisor', 'calendarDay', error)
  expect(write).toHaveBeenCalledTimes(1)
  vi.advanceTimersByTime(1)
  report('advisor', 'calendarDay', error)
  expect(write).toHaveBeenCalledTimes(2)
  expect(write).toHaveBeenLastCalledWith(expect.objectContaining({
    sayfa: '/takvim', mesaj: error.message, ayrinti: 'calendarDay\n42501',
  }))
})

it('oturumdaki 50 denemeden sonra durur ve kayıt hatasını yutar', async () => {
  const write = setup().mockRejectedValue(new Error('Bağlantı kesildi'))
  const report = makeErrorReporter(write)
  for (let index = 0; index < 50; index++) report('broker', 'systemErrors', new Error(String(index)))
  vi.advanceTimersByTime(60_000)
  makeErrorReporter(write)('broker', 'systemErrors', new Error('sonraki hata'))
  expect(write).toHaveBeenCalledTimes(50)
  await Promise.resolve()
})
