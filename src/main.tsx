import { ShowingReport } from './showing-report'
import { StrictMode, useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import type { Session } from '@supabase/supabase-js'
import * as api from './lib/api'
import { Field, formValues, Notice, useQuery, useSave } from './components'
import { CustomerPage, Customers, Properties, PropertyPage } from './records'
import { Dashboard } from './dashboard'
import { ExcelExport, OfficeUsers } from './broker-settings'
import { OfficeExpenses } from './office-expenses'
import { Earnings, EarningsMenuCard, PendingSales, Collections } from './earnings'
import { SalePage, Sales } from './sales'
import { CalendarPage } from './calendar'
import { ShowingPage, ShowingSaved, DailyActivity } from './showings'
import { SahibindenImportPage, SahibindenListingPage, SahibindenListings } from './sahibinden'
import { LandDealPage, LandDeals } from './land-deals'
import type { Profile } from './types'
import { day } from './lib/format'
import { SystemErrors } from './system-errors'
import { appVersion } from './lib/error-reporting'
import { WhatsAppSettings } from './whatsapp'
import { TaskEditPage, TasksPage } from './tasks'
import { Icon } from './icon'
import miniature from '/arkaplan-minyatur.svg?url'
import './style.css'

document.documentElement.style.setProperty('--miniature', `url("${miniature}")`)

const tabs = [
  { to: '/', label: 'Görevler', icon: 'M3 5h6v6H3z M4 7l2 2 4-5 M13 8h8 M3 14h6v6H3z M13 17h8' },
  { to: '/gosterim/yeni', label: 'Gösterim', icon: 'M12 5v14 M5 12h14' },
  { to: '/musteriler', label: 'Müşteriler', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M17 15a4 4 0 0 1 5 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M16 3a4 4 0 0 1 0 8' },
  { to: '/arsalar', label: 'Arsalar', icon: 'M3 21h18 M5 21V8l7-5 7 5v13 M9 21v-6h6v6 M9 10h6' },
  { to: '/menu', label: 'Menü', icon: 'M4 6h16 M4 12h16 M4 18h16' },
]

function BottomNav({ taskCount }: { taskCount?: number | null }) {
  const { pathname } = useLocation()
  const menuActive = !tabs.slice(0, 4).some(({ to }) => to === '/' ? pathname === '/' : pathname.startsWith(to))
    && !pathname.startsWith('/gosterim/') && !pathname.startsWith('/gorevler')
  return <nav className="tabbar" aria-label="Ana menü"><div>
    {tabs.map(({ to, label, icon }) => <NavLink key={to} to={to} end={to === '/'}
      className={({ isActive }) => isActive || (to === '/menu' && menuActive)
        || (to === '/gosterim/yeni' && pathname.startsWith('/gosterim/'))
        || (to === '/' && pathname.startsWith('/gorevler')) ? 'active' : undefined}>
      <span className="tab-icon"><Icon path={icon} />
        {to === '/' && Boolean(taskCount) && <span className="tab-count">
          {taskCount}<span className="sr-only"> bugün veya geciken açık görev</span>
        </span>}
      </span>{label}
    </NavLink>)}
  </div></nav>
}

function BrokerMenu() {
  const { data, error } = useQuery(api.recentSystemErrorCount)
  const pending = useQuery(api.pendingSaleCount)
  const collections = useQuery(api.dueCollectionCount)
  return <MenuGroup title="Broker" items={[
    ['/pano', 'Pano'], ['/raporlar/gosterim', 'Gösterim raporu'], ['/satislar', 'Satış ve kiralama'], ['/giderler', 'Ofis giderleri'],
    ['/onay-bekleyenler', 'Onay bekleyenler', pending.error, pending.data],
    ['/tahsilat-bekleyenler', 'Tahsilat bekleyenler', collections.error, collections.data],
    ['/sistem-hatalari', 'Sistem hataları', error ?? (data === undefined ? 'Özet yükleniyor…' : `Son 7 gün · ${data} hata`)],
  ]} />
}

function MenuGroup({ title, items, children }: {
  title: string; items: [string, string, string?, number?][]; children?: React.ReactNode
}) {
  return <section><h2>{title}</h2><div className="menu-group">
    {items.map(([path, label, detail, count]) => <Link className="menu-row" to={path} key={path}>
      <span>{label}{count !== undefined && <> <span className="sale-badge">{count}</span></>}{detail && <small className="muted">{detail}</small>}</span><Icon path="m9 6 6 6-6 6" />
    </Link>)}
    {children}
  </div></section>
}

function Menu({ profile }: { profile: Profile }) {
  const save = useSave()
  return <>
    <div className="page-heading"><div>
      <p className="muted">{profile.ad_soyad} · {profile.rol === 'broker' ? 'Broker' : 'Danışman'}</p>
      <h1>Menü</h1>
    </div></div>
    <EarningsMenuCard broker={profile.rol === 'broker'} />
    <MenuGroup title="Ofis" items={[[ '/portfoyler', 'Portföyler'], ['/takvim', 'Takvim'],
      ['/muteahhitler', 'Müteahhitler'], ['/ilanlar', 'İlanlar']]} />
    {profile.rol === 'broker' && <BrokerMenu />}
    <MenuGroup title="Hesap" items={[[ '/ayarlar', 'Ayarlar']]}>
      <button className="menu-row" disabled={save.busy} onClick={() => void save.run(api.signOut)}>
        Çıkış yap<Icon path="m9 6 6 6-6 6" />
      </button>
    </MenuGroup>
    {save.error && <Notice error>{save.error}</Notice>}
  </>
}

function LegacyLand() {
  const { pathname, search } = useLocation()
  const params = new URLSearchParams(search)
  const oldPath = pathname.replace(/^\/kat-karsiligi\/?/, '')
  const kind = params.get('sekme') === 'muteahhitler' ? 'muteahhitler' : 'arsalar'
  if (oldPath) return <Navigate replace to={'/' + oldPath + search} />
  const scope = params.get('kapsam') === 'ofis' ? '?kapsam=ofis' : kind === 'arsalar' ? '?kapsam=benim' : ''
  return <Navigate replace to={'/' + kind + scope} />
}

function Brand() {
  return <div className="brand"><img src={import.meta.env.BASE_URL + 'icons/icon-180.png'} alt="" width="40" height="40" />Kolay Tapu <span>Takip</span></div>
}

function UpdateBanner() {
  const registration = useRef<ServiceWorkerRegistration | undefined>(undefined)
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW({
    onRegisteredSW: (_, worker) => { registration.current = worker },
  })
  useEffect(() => {
    const check = () => { void registration.current?.update().catch(() => {}) }
    const foreground = () => { if (document.visibilityState === 'visible') check() }
    const timer = window.setInterval(check, 60 * 60 * 1000)
    document.addEventListener('visibilitychange', foreground)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', foreground)
    }
  }, [])
  if (!needRefresh) return null
  return <div className="update"><span role="status">Yeni sürüm hazır.</span><button className="secondary" onClick={() => void updateServiceWorker(true)}>Güncelle</button></div>
}

function AuthScreen() {
  const [reset, setReset] = useState(false)
  const [sent, setSent] = useState(false)
  const save = useSave()
  const heading = reset ? 'Şifremi unuttum' : 'Giriş yap'
  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    void save.run(async () => {
      if (reset) {
        await api.resetPassword(values.text('email'))
        setSent(true)
      } else {
        await api.signIn(values.text('email'), password)
      }
    })
  }
  return <div className="auth">
    <div className="auth-card">
      <div className="auth-brand"><Brand /></div>
      <main className="auth-content">
        <h1>{heading}</h1>
        {!api.configured && <Notice error>Supabase bağlantısı yapılandırılmadı. Kurulum için README dosyasına bakın.</Notice>}
        {sent ? <Notice>Adres kayıtlıysa şifre yenileme e-postası gönderildi. Gelen kutunuzu kontrol edin.</Notice> :
          <form className="form" onSubmit={submit}>
            <Field label="E-posta" name="email" type="email" autoComplete="username" required />
            {!reset && <Field label="Şifre" name="password" type="password" autoComplete="current-password" required />}
            {save.error && <Notice error>{save.error}</Notice>}
            <button className="primary" disabled={!api.configured || save.busy}>{save.busy ? 'İşlem sürüyor…' : reset ? 'Yenileme e-postası gönder' : 'Giriş yap'}</button>
          </form>
        }
        <button className="text-button" onClick={() => { setReset(!reset); setSent(false) }}>{reset ? 'Girişe dön' : 'Şifremi unuttum'}</button>
        <Link className="text-button" to="/aydinlatma">KVKK aydınlatma metni</Link>
      </main>
    </div>
  </div>
}

function PasswordFields() {
  return <>
    <Field label="Yeni şifre" name="password" type="password" autoComplete="new-password" minLength={8} required />
    <Field label="Yeni şifre tekrar" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
  </>
}

function validatedPassword(form: FormData) {
  const password = String(form.get('password') ?? '')
  if (password.length < 8) throw new Error('Şifre en az 8 karakter olmalı.')
  if (password !== form.get('confirmation')) throw new Error('Şifreler eşleşmiyor.')
  return password
}

function PasswordSetup({ profile, recovery, completed }: {
  profile: Profile
  recovery: boolean
  completed: (name: string) => void
}) {
  const save = useSave()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('ad_soyad') ?? '').trim()
    void save.run(async () => {
      if (!name) throw new Error('Adınızı ve soyadınızı girin.')
      const password = validatedPassword(form)
      if (name !== profile.ad_soyad) await api.updateProfileName(name)
      await api.changePassword(password)
      completed(name)
    })
  }

  return <div className="auth">
    <div className="auth-card">
      <div className="auth-brand"><Brand /></div>
      <main className="auth-content">
        <h1>{recovery ? 'Yeni şifreni belirle' : 'İlk giriş: kendi şifreni belirle'}</h1>
        <form className="form" onSubmit={submit}>
          <Field label="Ad soyad" name="ad_soyad" autoComplete="name" defaultValue={profile.ad_soyad} required />
          <PasswordFields />
          {save.error && <Notice error>{save.error}</Notice>}
          <button className="primary" disabled={save.busy}>Kaydet ve devam et</button>
        </form>
        <button className="text-button" onClick={() => void save.run(api.signOut)} disabled={save.busy}>Çıkış yap</button>
      </main>
    </div>
  </div>
}

function Settings({ profile, nameChanged }: { profile: Profile; nameChanged: (name: string) => void }) {
  const nameSave = useSave()
  const passwordSave = useSave()
  const [nameSaved, setNameSaved] = useState(false)
  const [passwordSaved, setPasswordSaved] = useState(false)

  function submitName(event: FormEvent<HTMLFormElement>) {
    const name = formValues(event).text('ad_soyad')
    setNameSaved(false)
    void nameSave.run(async () => {
      if (!name) throw new Error('Adınızı ve soyadınızı girin.')
      await api.updateProfileName(name)
      nameChanged(name)
      setNameSaved(true)
    })
  }

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const values = new FormData(form)
    setPasswordSaved(false)
    void passwordSave.run(async () => {
      await api.changePassword(validatedPassword(values))
      form.reset()
      setPasswordSaved(true)
    })
  }

  return <>
    <div className="page-heading"><div><p className="muted">{profile.ad_soyad}</p><h1>Ayarlar</h1></div></div>
    <div className="form">
      <form className="panel form" onSubmit={submitName}>
        <h2>Profilim</h2>
        <p>{profile.email}</p>
        <Field label="Ad soyad" name="ad_soyad" autoComplete="name" defaultValue={profile.ad_soyad}
          required disabled={nameSave.busy} onChange={() => setNameSaved(false)} />
        {nameSave.error && <Notice error>{nameSave.error}</Notice>}
        {nameSaved && <Notice>Ad soyad güncellendi.</Notice>}
        <button className="primary" disabled={nameSave.busy}>Ad soyadı kaydet</button>
      </form>
      <form className="panel form" onSubmit={submitPassword} onChange={() => setPasswordSaved(false)}>
        <h2>Şifremi değiştir</h2>
        <fieldset className="form" disabled={passwordSave.busy}>
          <PasswordFields />
        </fieldset>
        {passwordSave.error && <Notice error>{passwordSave.error}</Notice>}
        {passwordSaved && <Notice>Şifreniz değiştirildi.</Notice>}
        <button className="secondary" disabled={passwordSave.busy}>Şifreyi kaydet</button>
      </form>
      {profile.rol === 'broker' && <>
        <OfficeUsers profile={profile} />
        <ExcelExport broker />
        <WhatsAppSettings />

        <Link className="secondary justify-self-start" to="/ayarlar/sahibinden">Sahibinden'den İçe Aktar</Link>
      </>}
      {profile.rol !== 'broker' && <>
        <Link className="secondary" to="/satislar">Satış ve kiralama</Link>
        <ExcelExport broker={false} />
      </>}
      <p className="muted">Uygulama sürümü {appVersion}</p>
    </div>
  </>
}

function Disclosure() {
  return <div className="auth"><main className="panel form disclosure">
    <h1>KVKK aydınlatma metni</h1>
    <p>Müşteri telefonları kişisel veridir. Aydınlatma metni Kolay Tapu ofisi tarafından yayımlanacaktır.</p>
    <Link className="secondary" to="/">Geri dön</Link>
  </main></div>
}

function Account({ session, recovery, completed }: {
  session: Session
  recovery: boolean
  completed: () => void
}) {
  const id = session.user.id
  const [savedName, setSavedName] = useState<string>()
  const load = useCallback(() => api.getProfile(id), [id])
  const { data, error } = useQuery(load)
  const save = useSave()
  if (!data?.aktif) return <main className="content">
    <Notice error={Boolean(error || data)}>{error ?? (data ? 'Hesabınız pasif. Ofisinizle iletişime geçin.' : 'Hesap yükleniyor…')}</Notice>
    {(error || data) && <button className="secondary" onClick={() => void save.run(api.signOut)} disabled={save.busy}>Çıkış yap</button>}
    {save.error && <Notice error>{save.error}</Notice>}
  </main>
  const profile = { ...data, ad_soyad: savedName ?? data.ad_soyad }
  if (recovery || (profile.rol !== 'broker' && session.user.user_metadata.sifre_degisti !== true)) {
    return <PasswordSetup profile={profile} recovery={recovery} completed={name => {
      setSavedName(name)
      completed()
    }} />
  }
  return <Workspace profile={profile} nameChanged={setSavedName} />
}

function Workspace({ profile, nameChanged }: { profile: Profile; nameChanged: (name: string) => void }) {
  const location = useLocation()
  const broker = profile.rol === 'broker'
  const [today, setToday] = useState(day)
  const [countRevision, setCountRevision] = useState(0)
  const refreshCount = useCallback(() => setCountRevision(value => value + 1), [])
  const countKey = `${location.pathname}:${countRevision}`
  useEffect(() => { window.scrollTo(0, 0) }, [location.pathname])
  const [taskCounts, setTaskCounts] = useState<{ vadesi_gelen: number; yarin: number } | null>(null)
  useEffect(() => {
    let current = true
    const prepare = broker ? api.prepareCollectionTasks().catch(() => undefined) : Promise.resolve()
    prepare.then(() => api.openTaskCounts(today)).then(
      value => { if (current) setTaskCounts(value) },
      () => { if (current) setTaskCounts(null) },
    )
    return () => { current = false }
  }, [today, profile.id, countKey, broker])

  useEffect(() => {
    const updateDay = () => setToday(day())
    const interval = window.setInterval(updateDay, 30_000)
    function onFocus() {
      updateDay()
      refreshCount()
    }
    window.addEventListener('focus', onFocus)
    return () => {
      window.clearInterval(interval)
      window.removeEventListener('focus', onFocus)
    }
  }, [refreshCount])

  return <>
    <main className="content">
      <Routes>
        <Route index element={<>
          {location.state?.passwordSetupCompleted && <Notice>iPhone'da Safari &gt; Paylaş &gt; Ana Ekrana Ekle ile uygulamayı kur</Notice>}
          <TasksPage profile={profile} today={today} startTomorrow={false} refreshCount={refreshCount} />
          <DailyActivity profile={profile} today={today} refreshCount={refreshCount} />
        </>} />
        <Route path="portfoyler" element={<Properties />} />
        <Route path="portfoyler/yeni" element={<PropertyPage profile={profile} />} />
        <Route path="portfoyler/:id" element={<PropertyPage profile={profile} />} />
        <Route path="portfoyler/:id/duzenle" element={<PropertyPage edit profile={profile} />} />
        <Route path="musteriler" element={<Customers profile={profile} />} />
        <Route path="musteriler/yeni" element={<CustomerPage profile={profile} />} />
        <Route path="musteriler/:id" element={<CustomerPage profile={profile} />} />
        <Route path="musteriler/:id/duzenle" element={<CustomerPage edit profile={profile} />} />
        <Route path="kazanclarim" element={<Earnings profile={profile} />} />
        {broker && <Route path="onay-bekleyenler" element={<PendingSales queue broker />} />}
        {broker && <Route path="tahsilat-bekleyenler" element={<Collections today={today} />} />}
        {broker && <Route path="tahsilat-bekleyenler/:id" element={<SalePage profile={profile} collect />} />}
        {broker && <Route path="onay-bekleyenler/:id" element={<SalePage profile={profile} approve />} />}
        <Route path="satislar" element={<Sales profile={profile} />} />
        <Route path="satislar/yeni" element={<SalePage profile={profile} />} />
        <Route path="satislar/:id" element={<SalePage profile={profile} />} />
        <Route path="satislar/:id/duzenle" element={<SalePage profile={profile} edit />} />
        <Route path="raporlar/gosterim" element={<ShowingReport profile={profile} today={today} />} />
        <Route path="giderler" element={broker ? <OfficeExpenses today={today} /> : <Navigate to="/" replace />} />
        {broker && <Route path="pano" element={<Dashboard />} />}
        <Route path="gorevler" element={<TasksPage key={location.search} startTomorrow={new URLSearchParams(location.search).get('gun') === 'yarin'} profile={profile} today={today} refreshCount={refreshCount} />} />
        <Route path="gorevler/:id/duzenle" element={<TaskEditPage profile={profile} today={today} refreshCount={refreshCount} />} />
        <Route path="takvim" element={<CalendarPage advisorId={profile.id} />} />
        <Route path="gosterim/yeni" element={<ShowingPage profile={profile} />} />
        <Route path="gosterim/:id/kaydedildi" element={<ShowingSaved profile={profile} />} />
        <Route path="gosterim/:id" element={<ShowingPage profile={profile} />} />
        <Route path="menu" element={<Menu profile={profile} />} />
        {broker && <Route path="sistem-hatalari" element={<SystemErrors />} />}
        <Route path="kat-karsiligi/*" element={<LegacyLand />} />
        {(['arsalar', 'muteahhitler'] as const).flatMap(kind => [
          <Route key={kind + '-list'} path={kind} element={<LandDeals key={kind} kind={kind} profile={profile} />} />,
          <Route key={kind + '-new'} path={`${kind}/yeni`} element={<LandDealPage key={kind} kind={kind} profile={profile} />} />,
          <Route key={kind} path={`${kind}/:id`} element={<LandDealPage kind={kind} profile={profile} />} />,
          <Route key={kind + '-edit'} path={`${kind}/:id/duzenle`} element={<LandDealPage kind={kind} profile={profile} edit />} />,
        ])}
        <Route path="ilanlar" element={<SahibindenListings />} />
        <Route path="ilanlar/:id" element={<SahibindenListingPage broker={broker} />} />
        <Route path="ayarlar" element={broker && location.hash === '#sistem-hatalari'
          ? <Navigate replace to="/sistem-hatalari" /> : <Settings profile={profile} nameChanged={nameChanged} />} />
        {broker && <Route path="ayarlar/sahibinden" element={<SahibindenImportPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </main>
    <BottomNav taskCount={taskCounts?.vadesi_gelen} />
  </>
}

const passwordSetupKey = 'kt-password-setup'

function App() {
  const navigate = useNavigate()
  const [auth, setAuth] = useState<{ session: Session | null; passwordSetup: boolean }>()
  useEffect(() => api.watchSession((session, requiresPasswordSetup) => {
    if (session && (requiresPasswordSetup || sessionStorage.getItem('kt-recovery') === 'true')) {
      sessionStorage.setItem(passwordSetupKey, session.user.id)
      sessionStorage.removeItem('kt-recovery')
    }
    setAuth({
      session,
      passwordSetup: session !== null && sessionStorage.getItem(passwordSetupKey) === session.user.id,
    })
  }), [])

  const session = auth?.session
  function completePasswordSetup() {
    sessionStorage.removeItem(passwordSetupKey)
    navigate('/', { replace: true, state: { passwordSetupCompleted: true } })
    setAuth(current => current && current.session?.user.id === session?.user.id ? { ...current, passwordSetup: false } : current)
  }

  return <>
    <UpdateBanner />
    {!auth ? <main className="content"><Notice>Oturum kontrol ediliyor…</Notice></main> :
      <Routes>
        <Route path="/aydinlatma" element={<Disclosure />} />
        <Route path="*" element={session
          ? <Account key={session.user.id} session={session} recovery={auth.passwordSetup} completed={completePasswordSetup} />
          : <AuthScreen />} />
      </Routes>}
  </>
}

api.watchBrowserErrors()
createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter basename={import.meta.env.BASE_URL}><App /></BrowserRouter></StrictMode>)
