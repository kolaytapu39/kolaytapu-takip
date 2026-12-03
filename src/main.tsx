import { StrictMode, useCallback, useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import type { Session } from '@supabase/supabase-js'
import * as api from './lib/api'
import { Field, formValues, Notice, useQuery, useSave } from './components'
import { CustomerPage, Customers, Properties, PropertyPage } from './records'
import { ShowingPage, Today } from './showings'
import { SahibindenImportPage, SahibindenListingPage, SahibindenListings } from './sahibinden'
import type { Profile } from './types'
import './style.css'

const tabs = [
  { to: '/', label: 'Bugün', icon: 'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 15h3' },
  { to: '/gosterim/yeni', label: 'Gösterim+', icon: 'M12 5v14 M5 12h14' },
  { to: '/musteriler', label: 'Müşteriler', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M17 15a4 4 0 0 1 5 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M16 3a4 4 0 0 1 0 8' },
  { to: '/portfoyler', label: 'Portföyler', icon: 'M3 10l9-7 9 7v10H3z M9 20v-7h6v7' },
  { to: '/ilanlar', label: 'İlanlar', icon: 'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5' },
]

function Brand() {
  return <div className="brand"><img src={import.meta.env.BASE_URL + 'icons/icon-180.png'} alt="" width="40" height="40" />Kolay Tapu <span>Takip</span></div>
}

function UpdateBanner() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()
  if (!needRefresh) return null
  return <div className="update"><span role="status">Yeni sürüm hazır.</span><button className="secondary" onClick={() => void updateServiceWorker(true)}>Güncelle</button></div>
}

function AuthScreen({ recovery, completed }: { recovery: boolean; completed: () => void }) {
  const [reset, setReset] = useState(false)
  const [sent, setSent] = useState(false)
  const save = useSave()
  const heading = recovery ? 'Yeni şifre belirle' : reset ? 'Şifremi unuttum' : 'Giriş yap'
  function submit(event: FormEvent<HTMLFormElement>) {
    const values = formValues(event)
    const password = String(new FormData(event.currentTarget).get('password') ?? '')
    void save.run(async () => {
      if (recovery) {
        await api.changePassword(password)
        completed()
      } else if (reset) {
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
            {!recovery && <Field label="E-posta" name="email" type="email" autoComplete="username" required />}
            {(!reset || recovery) && <Field label={recovery ? 'Yeni şifre' : 'Şifre'} name="password" type="password" autoComplete={recovery ? 'new-password' : 'current-password'} minLength={recovery ? 8 : undefined} required />}
            {save.error && <Notice error>{save.error}</Notice>}
            <button className="primary" disabled={!api.configured || save.busy}>{save.busy ? 'İşlem sürüyor…' : reset ? 'Yenileme e-postası gönder' : recovery ? 'Şifreyi kaydet' : 'Giriş yap'}</button>
          </form>
        }
        {!recovery && <button className="text-button" onClick={() => { setReset(!reset); setSent(false) }}>{reset ? 'Girişe dön' : 'Şifremi unuttum'}</button>}
        <Link className="text-button" to="/aydinlatma">KVKK aydınlatma metni</Link>
      </main>
    </div>
  </div>
}

function Disclosure() {
  return <div className="auth"><main className="panel form disclosure">
    <h1>KVKK aydınlatma metni</h1>
    <p>Müşteri telefonları kişisel veridir. Aydınlatma metni Kolay Tapu ofisi tarafından yayımlanacaktır.</p>
    <Link className="secondary" to="/">Geri dön</Link>
  </main></div>
}

function Account({ id }: { id: string }) {
  const load = useCallback(() => api.getProfile(id), [id])
  const { data, error } = useQuery(load)
  const save = useSave()
  if (!data?.aktif) return <main className="content">
    <Notice error={Boolean(error || data)}>{error ?? (data ? 'Hesabınız pasif. Ofisinizle iletişime geçin.' : 'Hesap yükleniyor…')}</Notice>
    {(error || data) && <button className="secondary" onClick={() => void save.run(api.signOut)} disabled={save.busy}>Çıkış yap</button>}
    {save.error && <Notice error>{save.error}</Notice>}
  </main>
  return <Workspace profile={data} />
}

function Workspace({ profile }: { profile: Profile }) {
  const save = useSave()
  const broker = profile.rol === 'broker'
  return <>
    <header className="topbar"><div className="topbar-content">
      <Link to="/" aria-label="Kolay Tapu Takip, Bugün"><Brand /></Link>
      <div className="account"><span>{profile.ad_soyad} · {profile.rol === 'broker' ? 'Broker' : 'Danışman'}</span>
        <Link className="logout inline-flex items-center" to="/ayarlar">Ayarlar</Link>
        <button className="logout" onClick={() => void save.run(api.signOut)} disabled={save.busy}>Çıkış yap</button>
      </div>
    </div></header>
    <main className="content">
      {save.error && <Notice error>{save.error}</Notice>}
      <Routes>
        <Route index element={<Today profile={profile} />} />
        <Route path="portfoyler" element={<Properties profile={profile} />} />
        <Route path="portfoyler/yeni" element={<PropertyPage profile={profile} />} />
        <Route path="portfoyler/:id" element={<PropertyPage profile={profile} />} />
        <Route path="portfoyler/:id/duzenle" element={<PropertyPage edit profile={profile} />} />
        <Route path="musteriler" element={<Customers />} />
        <Route path="musteriler/yeni" element={<CustomerPage profile={profile} />} />
        <Route path="musteriler/:id" element={<CustomerPage profile={profile} />} />
        <Route path="musteriler/:id/duzenle" element={<CustomerPage edit profile={profile} />} />
        <Route path="gosterim/yeni" element={<ShowingPage profile={profile} />} />
        <Route path="gosterim/:id" element={<ShowingPage profile={profile} />} />
        <Route path="ilanlar" element={<SahibindenListings />} />
        <Route path="ilanlar/:id" element={<SahibindenListingPage broker={broker} />} />
        <Route path="ayarlar" element={<>
          <div className="page-heading"><h1>Ayarlar</h1></div>
          <div className="panel form">
            <p>{profile.ad_soyad} · {profile.email}</p>
            {broker && <Link className="secondary justify-self-start" to="/ayarlar/sahibinden">Sahibinden'den İçe Aktar</Link>}
          </div>
        </>} />
        {broker && <Route path="ayarlar/sahibinden" element={<SahibindenImportPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </main>
    <nav className="tabbar" aria-label="Ana menü">
      <div>{tabs.map(({ to, label, icon }) =>
        <NavLink key={to} to={to} end={to === '/'}>
          <svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
          {label}
        </NavLink>,
      )}</div>
    </nav>
  </>
}

function App() {
  const [session, setSession] = useState<Session | null | undefined>()
  const [recovery, setRecovery] = useState(() => sessionStorage.getItem('kt-recovery') === 'true')
  useEffect(() => api.watchSession((nextSession, event) => {
    if (event === 'PASSWORD_RECOVERY') {
      sessionStorage.setItem('kt-recovery', 'true')
      setRecovery(true)
    }
    if (event === 'SIGNED_OUT') {
      sessionStorage.removeItem('kt-recovery')
      setRecovery(false)
    }
    setSession(nextSession)
  }), [])

  return <>
    <UpdateBanner />
    <Routes>
      <Route path="/aydinlatma" element={<Disclosure />} />
      <Route path="*" element={session === undefined ? <main className="content"><Notice>Oturum kontrol ediliyor…</Notice></main> :
        session && !recovery ? <Account key={session.user.id} id={session.user.id} /> :
          <AuthScreen key={String(Boolean(session && recovery))} recovery={Boolean(session && recovery)} completed={() => {
            sessionStorage.removeItem('kt-recovery')
            setRecovery(false)
          }} />} />
    </Routes>
  </>
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter basename={import.meta.env.BASE_URL}><App /></BrowserRouter></StrictMode>)
