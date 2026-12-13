import { createContext, FormEvent, ReactNode, useContext, useEffect, useMemo, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup, signOut, updateProfile, User, GoogleAuthProvider } from 'firebase/auth'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { Activity, ArrowDownRight, ArrowUpRight, Bell, Check, ChevronDown, ChevronRight, CircleHelp, CreditCard, Eye, EyeOff, Fingerprint, Globe2, LayoutDashboard, LockKeyhole, LogOut, Mail, Moon, MoreHorizontal, Search, Settings, ShieldCheck, Sun, UserRound, Wallet } from 'lucide-react'
import { auth, db, firebaseConfigured } from './firebase'

type Preferences = { productEmails: boolean; marketAlerts: boolean; securityAlerts: boolean; darkMode: boolean }
type DemoUser = { uid: string; email: string; displayName: string; emailVerified: boolean }
type SessionUser = User | DemoUser
type AuthContextValue = { user: SessionUser | null; loading: boolean; preferences: Preferences; savePreferences: (next: Preferences) => Promise<void>; error: string; setError: (value: string) => void }

const defaults: Preferences = { productEmails: true, marketAlerts: true, securityAlerts: true, darkMode: false }
const AuthContext = createContext<AuthContextValue | null>(null)
const demoKey = 'finova-demo-user'
const prefsKey = 'finova-demo-preferences'
const useAuth = () => { const value = useContext(AuthContext); if (!value) throw new Error('Auth context is not available'); return value }
const isDemo = (user: SessionUser): user is DemoUser => 'uid' in user && !('providerData' in user)

function App() {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [loading, setLoading] = useState(true)
  const [preferences, setPreferences] = useState<Preferences>(defaults)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!auth) {
      const saved = localStorage.getItem(demoKey)
      setUser(saved ? JSON.parse(saved) as DemoUser : null)
      setLoading(false)
      return
    }
    return onAuthStateChanged(auth, (next) => { setUser(next); setLoading(false) })
  }, [])

  useEffect(() => {
    if (!user) { setPreferences(defaults); return }
    if (isDemo(user)) {
      try { setPreferences({ ...defaults, ...JSON.parse(localStorage.getItem(prefsKey) ?? '{}') }) } catch { setPreferences(defaults) }
      return
    }
    if (!db) return
    return onSnapshot(doc(db, 'users', user.uid), (snapshot) => {
      setPreferences({ ...defaults, ...(snapshot.data()?.preferences ?? {}) })
    }, () => setError('Could not sync your settings. Check your Firestore rules and connection.'))
  }, [user])

  useEffect(() => { document.documentElement.dataset.theme = preferences.darkMode ? 'dark' : 'light' }, [preferences.darkMode])

  const savePreferences = async (next: Preferences) => {
    setPreferences(next)
    if (user && isDemo(user)) localStorage.setItem(prefsKey, JSON.stringify(next))
    else if (user && db) await setDoc(doc(db, 'users', user.uid), { preferences: next, updatedAt: new Date().toISOString() }, { merge: true })
  }
  const value = useMemo(() => ({ user, loading, preferences, savePreferences, error, setError }), [user, loading, preferences, error])

  return <AuthContext.Provider value={value}><Routes>
    <Route path="/login" element={<AuthPage mode="login" />} />
    <Route path="/signup" element={<AuthPage mode="signup" />} />
    <Route path="/forgot-password" element={<AuthPage mode="reset" />} />
    <Route path="/" element={<Protected><Dashboard /></Protected>} />
    <Route path="/profile" element={<Protected><Profile /></Protected>} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></AuthContext.Provider>
}

function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="loading-screen"><div className="loader" />Loading your account…</div>
  return user ? <>{children}</> : <Navigate to="/login" state={{ from: location }} replace />
}

function AuthPage({ mode }: { mode: 'login' | 'signup' | 'reset' }) {
  const { user, setError, error } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [showDemo, setShowDemo] = useState(false)
  const title = mode === 'signup' ? 'Create your account' : mode === 'reset' ? 'Reset your password' : 'Welcome back'

  useEffect(() => { if (user) navigate('/', { replace: true }) }, [user, navigate])
  const demoLogin = (address = email || 'alex.morgan@example.com', displayName?: string) => {
    const demo: DemoUser = { uid: 'demo-' + address.toLowerCase(), email: address, displayName: displayName || address.split('@')[0].replace(/[._-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), emailVerified: true }
    localStorage.setItem(demoKey, JSON.stringify(demo)); window.location.href = '/'
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setError(''); setMessage(''); setBusy(true)
    try {
      if (mode === 'reset') {
        if (auth) await sendPasswordResetEmail(auth, email)
        else setMessage(`Preview mode: password reset email prepared for ${email}. Connect Firebase to send it.`)
        if (auth) setMessage('Password reset link sent. Check your inbox.')
      } else if (!auth || !firebaseConfigured) {
        demoLogin(email, mode === 'signup' ? name : undefined)
      } else if (mode === 'signup') {
        const result = await createUserWithEmailAndPassword(auth, email, password)
        await updateProfile(result.user, { displayName: name })
        await setDoc(doc(db!, 'users', result.user.uid), { displayName: name, email, preferences: defaults, updatedAt: new Date().toISOString() }, { merge: true })
        await sendEmailVerification(result.user)
        setMessage('Account created. We sent a verification link to your email.')
      } else await signInWithEmailAndPassword(auth, email, password)
    } catch (reason) { setError(authMessage(reason)) } finally { setBusy(false) }
  }
  const google = async () => {
    setError(''); setBusy(true)
    try { if (auth) await signInWithPopup(auth, new GoogleAuthProvider()); else demoLogin('alex.morgan@gmail.com') }
    catch (reason) { setError(authMessage(reason)) } finally { setBusy(false) }
  }

  return <main className="auth-layout">
    <section className="auth-story">
      <a className="brand brand-light" href="/"><span className="brand-mark"><Activity size={19} strokeWidth={2.5} /></span> finova<span className="brand-period">.</span></a>
      <div className="story-copy"><span className="eyebrow">A clearer view of your money</span><h1>Make every<br />move <em>count.</em></h1><p>One secure place for the financial details that help you move forward.</p><div className="story-chart"><div className="chart-label"><span>Portfolio value</span><strong>$42,680.50 <small>+8.4%</small></strong></div><div className="chart-bars">{[35, 42, 38, 54, 47, 59, 52, 69, 61, 77, 70, 88, 81, 96].map((height, i) => <span key={i} style={{ height: `${height}%` }} />)}</div><div className="chart-foot"><span>JUN 01</span><span>JUN 08</span><span>JUN 15</span><span>JUN 22</span></div></div></div>
      <div className="story-footer"><span>Bank-level security</span><span>·</span><span>Your data stays yours</span></div>
    </section>
    <section className="auth-panel"><div className="auth-box"><div className="auth-mobile-brand"><a className="brand" href="/"><span className="brand-mark"><Activity size={19} /></span> finova<span className="brand-period">.</span></a></div>
      <span className="eyebrow">{mode === 'reset' ? 'Account recovery' : mode === 'signup' ? 'Get started' : 'Your account'}</span><h2>{title}</h2><p className="auth-subtitle">{mode === 'reset' ? 'We’ll email you a secure link to choose a new password.' : mode === 'signup' ? 'Set up your secure Finova profile in a few steps.' : 'Sign in to your financial workspace.'}</p>
      {mode !== 'reset' && firebaseConfigured && <><button className="google-button" onClick={google} disabled={busy}><GoogleMark /> Continue with Google</button><div className="divider"><span>or continue with email</span></div></>}
      {mode !== 'reset' && !firebaseConfigured && <div className="preview-note"><ShieldCheck size={15} /> Preview mode · Firebase is not configured</div>}
      <form className="auth-form" onSubmit={submit}>
        {mode === 'signup' && <label>Full name<div className="input-wrap"><UserRound size={17} /><input required value={name} onChange={e => setName(e.target.value)} placeholder="Alex Morgan" autoComplete="name" /></div></label>}
        <label>Email address<div className="input-wrap"><Mail size={17} /><input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" /></div></label>
        {mode !== 'reset' && <label>Password<div className="input-wrap"><LockKeyhole size={17} /><input required minLength={8} type={visible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} /><button type="button" className="icon-button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>}
        {mode === 'login' && <div className="form-meta"><label className="check-label"><input type="checkbox" /> Remember me</label><a href="/forgot-password">Forgot password?</a></div>}
        {error && <div className="notice error-notice">{error}</div>}{message && <div className="notice success-notice"><Check size={16} />{message}</div>}
        <button className="primary-button" disabled={busy}>{busy ? 'Please wait…' : mode === 'reset' ? 'Send reset link' : !firebaseConfigured ? 'Continue in preview' : mode === 'signup' ? 'Create account' : 'Sign in'}<ChevronRight size={17} /></button>
      </form>
      {mode === 'login' && <button className="preview-link" onClick={() => setShowDemo(!showDemo)}>Explore the demo <ChevronDown size={15} /></button>}
      {mode === 'login' && showDemo && <div className="demo-box"><p>Preview mode keeps a sample account in this browser. For real Firebase authentication, configure the project environment variables.</p><button className="demo-button" onClick={() => demoLogin()}>Continue with sample account <ArrowUpRight size={15} /></button></div>}
      <p className="auth-switch">{mode === 'signup' ? 'Already have an account?' : mode === 'reset' ? 'Remember your password?' : 'New to Finova?'} <a href={mode === 'signup' ? '/login' : mode === 'reset' ? '/login' : '/signup'}>{mode === 'signup' || mode === 'reset' ? 'Sign in' : 'Create an account'}</a></p>
      <div className="auth-assurance"><ShieldCheck size={15} /> Protected with 256-bit encryption</div>
    </div></section>
  </main>
}

function Dashboard() {
  const { user, preferences } = useAuth()
  const [menu, setMenu] = useState(false)
  const navigate = useNavigate()
  const name = user?.displayName || user?.email?.split('@')[0] || 'Account'
  return <div className="app-shell"><Sidebar active="overview" /><main className="main-area"><Topbar title="Overview" onProfile={() => navigate('/profile')} menu={menu} setMenu={setMenu} />
    <div className="content-area"><div className="welcome-row"><div><div className="eyebrow">MONDAY, JUNE 23, 2025</div><h1>Good morning, {name.split(' ')[0]} <span className="wave">✦</span></h1><p>Here’s your financial snapshot for today.</p></div><button className="date-button"><span className="live-dot" /> Live overview <ChevronDown size={15} /></button></div>
      <div className="metric-grid"><Metric icon={<Wallet size={19} />} label="Total balance" value="$24,680.50" change="+4.8%" tone="up" detail="vs. last month" /><Metric icon={<Activity size={19} />} label="Monthly income" value="$8,420.00" change="+2.3%" tone="up" detail="vs. last month" /><Metric icon={<CreditCard size={19} />} label="Monthly spending" value="$3,284.16" change="−6.1%" tone="down" detail="vs. last month" /><Metric icon={<Globe2 size={19} />} label="Investment return" value="$1,460.24" change="+12.6%" tone="up" detail="this month" /></div>
      <div className="overview-grid"><section className="surface balance-card"><div className="surface-head"><div><span className="eyebrow">BALANCE HISTORY</span><h3>Your cash flow</h3></div><button className="select-button">This month <ChevronDown size={14} /></button></div><div className="balance-summary"><strong>$24,680.50</strong><span className="positive-pill"><ArrowUpRight size={14} /> 8.4%</span><small>vs. previous period</small></div><div className="line-chart"><div className="chart-y"><span>$30k</span><span>$20k</span><span>$10k</span><span>$0</span></div><svg viewBox="0 0 760 205" preserveAspectRatio="none" role="img" aria-label="Balance increased steadily over the month"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#668bff" stopOpacity=".24"/><stop offset="100%" stopColor="#668bff" stopOpacity="0"/></linearGradient></defs><path d="M0 168 C35 150 45 174 80 143 S126 151 155 119 S204 139 232 107 S278 123 308 92 S352 108 385 73 S432 99 462 67 S503 87 535 56 S578 77 608 43 S650 61 681 33 S720 48 760 16 V205 H0Z" fill="url(#fill)"/><path d="M0 168 C35 150 45 174 80 143 S126 151 155 119 S204 139 232 107 S278 123 308 92 S352 108 385 73 S432 99 462 67 S503 87 535 56 S578 77 608 43 S650 61 681 33 S720 48 760 16" fill="none" stroke="#5578eb" strokeWidth="3" strokeLinecap="round"/></svg></div><div className="chart-dates"><span>Jun 1</span><span>Jun 5</span><span>Jun 10</span><span>Jun 15</span><span>Jun 20</span><span>Jun 23</span></div></section>
        <section className="surface accounts-card"><div className="surface-head"><div><span className="eyebrow">YOUR MONEY</span><h3>Accounts</h3></div><button className="more-button" aria-label="More account options"><MoreHorizontal size={20} /></button></div><Account name="Everyday checking" bank="Chase ·· 4821" amount="$8,420.00" icon="C" color="navy" /><Account name="High-yield savings" bank="Marcus ·· 0932" amount="$12,500.00" icon="M" color="gold" /><Account name="Investment account" bank="Fidelity ·· 6604" amount="$3,760.50" icon="F" color="green" /><button className="view-all">View all accounts <ChevronRight size={15} /></button></section></div>
      <div className="bottom-grid"><section className="surface transactions-card"><div className="surface-head"><div><span className="eyebrow">ACTIVITY</span><h3>Recent transactions</h3></div><button className="view-all inline">See all <ChevronRight size={15} /></button></div><div className="transaction-row"><div className="merchant-icon grocery">W</div><div className="transaction-info"><b>Whole Foods Market</b><small>Groceries · Today, 10:42 AM</small></div><strong>−$86.42</strong></div><div className="transaction-row"><div className="merchant-icon salary">↗</div><div className="transaction-info"><b>Acme Inc. · Direct deposit</b><small>Income · Today, 8:15 AM</small></div><strong className="green-text">+$4,200.00</strong></div><div className="transaction-row"><div className="merchant-icon coffee">◒</div><div className="transaction-info"><b>Blue Bottle Coffee</b><small>Food & drink · Yesterday</small></div><strong>−$12.50</strong></div></section>
        <section className="surface security-card"><div className="surface-head"><div><span className="eyebrow">ACCOUNT HEALTH</span><h3>Security center</h3></div><span className="secure-icon"><ShieldCheck size={18} /></span></div><p>Your account is looking good. Keep your profile and security settings up to date.</p><div className="security-line"><span><Check size={15} /> Email verified</span><b>Active</b></div><div className="security-line"><span><Fingerprint size={15} /> Sign-in protection</span><b>Enabled</b></div><button className="security-link" onClick={() => navigate('/profile')}>Manage security <ChevronRight size={15} /></button></section></div>
      <div className="dashboard-foot"><span>Finova Financial · Member FDIC</span><span>{preferences.darkMode ? 'Dark appearance enabled' : 'Your finances, in focus'}</span></div>
    </div></main></div>
}

function Metric({ icon, label, value, change, tone, detail }: { icon: ReactNode; label: string; value: string; change: string; tone: string; detail: string }) { return <section className="surface metric-card"><div className="metric-top"><span className="metric-icon">{icon}</span><span className={`metric-change ${tone}`}>{tone === 'up' ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{change}</span></div><span className="metric-label">{label}</span><strong>{value}</strong><small>{detail}</small></section> }
function Account({ name, bank, amount, icon, color }: { name: string; bank: string; amount: string; icon: string; color: string }) { return <div className="account-row"><span className={`bank-logo ${color}`}>{icon}</span><span className="account-copy"><b>{name}</b><small>{bank}</small></span><strong>{amount}</strong></div> }

function Sidebar({ active }: { active: string }) {
  const { user } = useAuth(); const navigate = useNavigate(); const name = user?.displayName || user?.email?.split('@')[0] || 'Alex Morgan'
  return <aside className="sidebar"><a className="brand" href="/"><span className="brand-mark"><Activity size={19} strokeWidth={2.5} /></span> finova<span className="brand-period">.</span></a><div className="workspace-label">WORKSPACE <button aria-label="Change workspace"><ChevronDown size={13} /></button></div><div className="workspace-select"><span className="workspace-avatar">{name.charAt(0).toUpperCase()}</span><span><b>{name}’s space</b><small>Personal account</small></span><ChevronDown size={14} /></div><div className="nav-label">MENU</div><button className={`nav-link ${active === 'overview' ? 'active' : ''}`} onClick={() => navigate('/')}><LayoutDashboard size={17} /> Overview</button><button className="nav-link" onClick={() => navigate('/')}><Wallet size={17} /> My accounts</button><button className="nav-link" onClick={() => navigate('/')}><Activity size={17} /> Transactions <span className="nav-count">4</span></button><button className="nav-link" onClick={() => navigate('/')}><CreditCard size={17} /> Cards</button><div className="nav-label settings-label">PREFERENCES</div><button className={`nav-link ${active === 'profile' ? 'active' : ''}`} onClick={() => navigate('/profile')}><Settings size={17} /> Settings</button><button className="nav-link" onClick={() => navigate('/profile')}><Bell size={17} /> Notifications</button><div className="sidebar-spacer" /><div className="help-card"><div className="help-icon"><CircleHelp size={17} /></div><b>Need a hand?</b><p>Our team is here for you.</p><button>Visit help center <ArrowUpRight size={13} /></button></div><button className="sidebar-user" onClick={() => navigate('/profile')}><span className="user-avatar">{name.charAt(0).toUpperCase()}</span><span><b>{name}</b><small>{user?.email}</small></span><MoreHorizontal size={18} /></button></aside>
}

function Topbar({ title, onProfile, menu, setMenu }: { title: string; onProfile: () => void; menu: boolean; setMenu: (value: boolean) => void }) {
  const { user } = useAuth()
  const logOut = async () => { if (auth) await signOut(auth); else { localStorage.removeItem(demoKey); window.location.href = '/login' } }
  return <header className="topbar"><div className="mobile-logo"><span className="brand-mark"><Activity size={18} /></span> finova<span className="brand-period">.</span></div><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><b>{title}</b></div><div className="top-actions">{(!firebaseConfigured || (user && isDemo(user))) && <span className="demo-mode-pill">PREVIEW DATA</span>}<label className="global-search"><Search size={16} /><input placeholder="Search anything..." /><kbd>⌘ K</kbd></label><button className="top-icon" aria-label="Notifications"><Bell size={18} /><i /></button><span className="top-divider" /><button className="top-profile" onClick={() => setMenu(!menu)}><span className="user-avatar">{user?.displayName?.charAt(0) || user?.email?.charAt(0) || 'A'}</span><ChevronDown size={14} /></button>{menu && <div className="profile-menu"><button onClick={onProfile}><UserRound size={15} /> Profile settings</button><button onClick={() => void logOut()}><LogOut size={15} /> Sign out</button></div>}</div></header>
}

function Profile() {
  const { user, preferences, savePreferences, error, setError } = useAuth()
  const [displayName, setDisplayName] = useState(user?.displayName || '')
  const [email, setEmail] = useState(user?.email || '')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState(false)
  const [tab, setTab] = useState('profile')
  useEffect(() => { setDisplayName(user?.displayName || ''); setEmail(user?.email || '') }, [user])
  const saveProfile = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setSaved(false); setError('')
    try {
      if (user && !isDemo(user) && auth) {
        await updateProfile(auth.currentUser!, { displayName })
        if (email !== user.email) { setError('Changing the sign-in email requires recent sign-in. Use Firebase reauthentication, then update the email.'); setBusy(false); return }
        if (db) await setDoc(doc(db, 'users', user.uid), { displayName, email, preferences, updatedAt: new Date().toISOString() }, { merge: true })
      } else if (user && isDemo(user)) {
        const updated = { ...user, displayName, email }; localStorage.setItem(demoKey, JSON.stringify(updated)); window.location.reload(); return
      }
      setSaved(true)
    } catch (reason) { setError(authMessage(reason)) } finally { setBusy(false) }
  }
  const togglePref = (key: keyof Preferences) => void savePreferences({ ...preferences, [key]: !preferences[key] })
  const verify = async () => { if (auth?.currentUser) { await sendEmailVerification(auth.currentUser); setSaved(true) } }
  const userVerified = user && ('emailVerified' in user ? user.emailVerified : false)

  return <div className="app-shell"><Sidebar active="profile" /><main className="main-area"><Topbar title="Settings" onProfile={() => setMenu(!menu)} menu={menu} setMenu={setMenu} /><div className="content-area settings-content"><div className="settings-title"><div><div className="eyebrow">YOUR ACCOUNT</div><h1>Settings</h1><p>Manage your profile and how Finova works for you.</p></div></div><div className="settings-layout"><aside className="settings-nav"><button onClick={() => setTab('profile')} className={tab === 'profile' ? 'selected' : ''}><UserRound size={16} /> Profile</button><button onClick={() => setTab('preferences')} className={tab === 'preferences' ? 'selected' : ''}><Bell size={16} /> Preferences</button><button onClick={() => setTab('security')} className={tab === 'security' ? 'selected' : ''}><ShieldCheck size={16} /> Security</button></aside><div className="settings-panels">
      {tab === 'profile' && <section className="surface settings-card"><div className="settings-card-title"><div><h3>Personal information</h3><p>Update the details connected to your account.</p></div><span className="edit-badge">PROFILE</span></div><form onSubmit={saveProfile}><div className="profile-identity"><span className="profile-big-avatar">{displayName.charAt(0) || 'A'}</span><div><b>{displayName || 'Your name'}</b><small>Personal account</small></div><button type="button" className="change-photo">Change photo</button></div><div className="form-grid"><label>Display name<div className="input-wrap"><UserRound size={16} /><input value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Your name" required /></div></label><label>Email address<div className="input-wrap"><Mail size={16} /><input type="email" value={email} onChange={e => setEmail(e.target.value)} required /><span className={userVerified ? 'verified-label' : 'unverified-label'}>{userVerified ? 'Verified' : 'Unverified'}</span></div></label></div><div className="profile-note"><LockKeyhole size={16} /><span>Your email is used for sign-in and important account updates.</span><button type="button" onClick={() => void verify()}>{userVerified ? 'Verified' : 'Verify email'}</button></div>{error && <div className="notice error-notice">{error}</div>}{saved && <div className="notice success-notice"><Check size={16} />Changes saved successfully.</div>}<div className="settings-save"><span>Changes are synced to your account.</span><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save changes'} <Check size={16} /></button></div></form></section>}
      {tab === 'preferences' && <section className="surface settings-card"><div className="settings-card-title"><div><h3>Preferences</h3><p>Choose what reaches your inbox and how Finova looks.</p></div></div><div className="pref-section-label">EMAIL UPDATES</div><Preference icon={<Mail size={17} />} title="Product updates" description="New features, product tips, and occasional news." checked={preferences.productEmails} onChange={() => togglePref('productEmails')} /><Preference icon={<Activity size={17} />} title="Market insights" description="A weekly digest of market activity and your watchlist." checked={preferences.marketAlerts} onChange={() => togglePref('marketAlerts')} /><div className="pref-section-label top-space">NOTIFICATIONS</div><Preference icon={<ShieldCheck size={17} />} title="Security alerts" description="Sign-ins, password changes, and account security events." checked={preferences.securityAlerts} onChange={() => togglePref('securityAlerts')} /><div className="pref-section-label top-space">APPEARANCE</div><Preference icon={preferences.darkMode ? <Moon size={17} /> : <Sun size={17} />} title="Dark mode" description="Syncs with your account and follows you across devices." checked={preferences.darkMode} onChange={() => togglePref('darkMode')} /><div className="sync-note"><Check size={15} /> Preferences sync to your profile in Firestore.</div></section>}
      {tab === 'security' && <section className="surface settings-card"><div className="settings-card-title"><div><h3>Security</h3><p>Manage your sign-in protection and account verification.</p></div></div><div className="security-setting"><span className="setting-icon"><Mail size={17} /></span><div><b>Email verification</b><small>{userVerified ? 'Your email address has been verified.' : 'Verify your email to protect account recovery.'}</small></div><button onClick={() => void verify()} disabled={!!userVerified}>{userVerified ? 'Verified' : 'Send verification'}</button></div><div className="security-setting"><span className="setting-icon"><LockKeyhole size={17} /></span><div><b>Password</b><small>Send a password reset link to your sign-in email.</small></div><button onClick={async () => { if (auth && user?.email) await sendPasswordResetEmail(auth, user.email); else setSaved(true) }}>Reset password</button></div><div className="security-setting"><span className="setting-icon"><Fingerprint size={17} /></span><div><b>Google sign-in</b><small>Use your Google account to sign in securely.</small></div><span className="connection-state">Available</span></div>{saved && <div className="notice success-notice"><Check size={16} />Request submitted.</div>}</section>}
    </div></div><div className="dashboard-foot"><span>Finova Financial · Member FDIC</span><span>Account settings</span></div></div></main></div>
}

function Preference({ icon, title, description, checked, onChange }: { icon: ReactNode; title: string; description: string; checked: boolean; onChange: () => void }) { return <div className="preference-row"><span className="preference-icon">{icon}</span><div className="preference-copy"><b>{title}</b><small>{description}</small></div><button role="switch" aria-checked={checked} className={`switch ${checked ? 'on' : ''}`} onClick={onChange}><span /></button></div> }
function GoogleMark() { return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.73 7.18l7.27 5.64c4.25-3.92 6.7-9.71 6.7-17.29z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.75-4.59l-7.98-6.19A23.84 23.84 0 0 0 0 24c0 3.87.93 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.47 0 11.91-2.13 15.88-5.8l-7.27-5.64c-2.02 1.35-4.61 2.15-8.61 2.15-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg> }
function authMessage(error: unknown) { const code = (error as { code?: string })?.code; const lookup: Record<string, string> = { 'auth/invalid-credential': 'Email or password is incorrect.', 'auth/email-already-in-use': 'An account with this email already exists.', 'auth/weak-password': 'Choose a stronger password (at least 8 characters).', 'auth/invalid-email': 'Enter a valid email address.', 'auth/popup-closed-by-user': 'Google sign-in was closed before completion.', 'auth/too-many-requests': 'Too many attempts. Please wait and try again.', 'auth/network-request-failed': 'Network issue. Check your connection and try again.' }; return lookup[code ?? ''] ?? (error instanceof Error ? error.message : 'Something went wrong. Please try again.') }

export default App
