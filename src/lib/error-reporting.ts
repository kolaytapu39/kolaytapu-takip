export const appVersion: string = import.meta.env.VITE_APP_VERSION

type ErrorRecord = {
  sayfa: string
  mesaj: string
  ayrinti: string
  surum: string
  tarayici: string
}

type ReportState = { count: number; recent: Record<string, number> }
const memory = new Map<string, ReportState>()

export function makeErrorReporter(write: (record: ErrorRecord) => Promise<void>) {
  return (userId: string, operation: string, error: unknown) => {
    try {
      const info = error as { code?: unknown; message?: unknown; stack?: unknown } | null
      const message = String(info?.message ?? error ?? 'Bilinmeyen hata').slice(0, 1000) || 'Bilinmeyen hata'
      const code = info?.code ? String(info.code) : ''
      const fingerprint = JSON.stringify([operation, code, message])
      const key = 'kt-error-log:' + userId
      let state = memory.get(key) ?? { count: 0, recent: {} }
      try {
        const saved = sessionStorage.getItem(key)
        if (saved) state = JSON.parse(saved) as ReportState
      } catch {
        // The in-memory quota also works when browser storage is unavailable.
      }
      const now = Date.now()
      if (state.count >= 50 || now - (state.recent[fingerprint] ?? -Infinity) < 60_000) return
      state.recent = Object.fromEntries(Object.entries(state.recent).filter(([, time]) => now - time < 60_000))
      state.recent[fingerprint] = now
      state.count++
      memory.set(key, state)
      try {
        sessionStorage.setItem(key, JSON.stringify(state))
      } catch {
        // Logging must never interrupt the application.
      }

      // Strip URL parameters and fragments from stack frames.
      const stack = typeof info?.stack === 'string' ? info.stack.split('\n').slice(1).join('\n')
        .replace(/([?&#])[^\s)]*/g, '') : ''
      void write({
        sayfa: window.location.pathname.slice(0, 300),
        mesaj: message,
        ayrinti: [operation, code, stack].filter(Boolean).join('\n').slice(0, 4000),
        surum: appVersion,
        tarayici: navigator.userAgent.slice(0, 500),
      }).catch(() => {})
    } catch {
      // A failure in reporting must never trigger another report.
    }
  }
}
