import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, KeyRound, LockKeyhole, Mail, ShieldCheck } from 'lucide-react'
import toast from 'react-hot-toast'
import { Brand } from '../components/Layout'
import { useApp } from '../context/AppContext'
import { endpoints, useMock } from '../api'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('admin')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login, user } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const fromPath = location.state?.from

  const submit = async (event) => {
    event.preventDefault()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
      setError('Enter a valid email address and a password of at least 6 characters.')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (!useMock) {
        const { data } = await endpoints.login({ email, password })
        const accountRole = String(data.user?.role || data.role || '').toLowerCase()
        if (!['admin', 'waiter', 'kitchen', 'customer'].includes(accountRole)) throw new Error('Your account does not have a supported role.')
        if (!data.token) throw new Error('The server did not return an access token.')
        login(accountRole, data.user?.email || email, data.token, data.user?.name, data.user?.id || data.user?._id, data.user?.phone)
        toast.success(`Signed in as ${data.user?.name || accountRole}`)
        navigate(fromPath && fromPath.startsWith(`/${accountRole}`) ? fromPath : `/${accountRole}`)
      } else {
        login(role, email)
        toast.success(`Welcome to the ${role} workspace`)
        navigate(`/${role}`)
      }
    } catch (requestError) {
      setError(requestError.message || 'We could not sign you in. Please check your details.')
    } finally { setBusy(false) }
  }

  return <div className="login-shell">
    <aside className="login-image">
      <div style={{ position: 'relative', zIndex: 1 }}>
        <div className="eyebrow" style={{ color: '#E8DCC5' }}>Rasoi Royale · Guest &amp; Team Portal</div>
        <h1 className="serif" style={{ maxWidth: 470, margin: '12px 0', color: '#FAF7F0', fontSize: 61, fontWeight: 400, lineHeight: .95 }}>Every service<br />served <i style={{ color: '#E8DCC5' }}>royally.</i></h1>
        <p style={{ maxWidth: 350, color: 'rgba(232,220,197,.82)', fontSize: 12, lineHeight: 1.8 }}>Sign in to track your dine-in orders and bookings, or access the restaurant service workspace.</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 26, color: 'rgba(232,220,197,.78)', fontSize: 10 }}><ShieldCheck size={15} color="#E8DCC5" /> Encrypted session access for guests &amp; Rasoi Royale team</div>
      </div>
      <div style={{ position: 'absolute', top: 28, left: 34, zIndex: 2 }}><Brand light /></div>
      <span style={{ position: 'absolute', right: 28, bottom: 23, color: 'rgba(245,241,232,.42)', fontSize: 9 }}>RASOI ROYALE · DINEFLOW</span>
    </aside>
    <main className="login-content">
      <div className="login-card">
        <Link to="/" className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, marginBottom: 38, fontSize: 10 }}><ArrowLeft size={13} /> Back to Rasoi Royale</Link>
        <div className="eyebrow">Good to have you back</div><h2 className="serif" style={{ margin: '5px 0 7px', fontSize: 41, fontWeight: 500 }}>Sign in to your table.</h2><p className="muted" style={{ marginTop: 0, fontSize: 11 }}>Your service, all in one place.</p>
        {user?.role && <div className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 18, padding: '10px 14px' }}>
          <div style={{ fontSize: 11 }}><span className="muted">Signed in as </span><b>{user.name || user.email}</b></div>
          <Link to={`/${user.role}`} className="btn btn-quiet" style={{ minHeight: 32, padding: '0 10px', fontSize: 10 }}>Open {user.role}</Link>
        </div>}
        <form onSubmit={submit} style={{ display: 'grid', gap: 14, marginTop: 27 }}>
          <label className="field-label">Email address<div style={{ position: 'relative' }}><Mail size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} /><input required type="email" autoComplete="username" className="field" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} style={{ paddingLeft: 38 }} /></div></label>
          <label className="field-label">Password<div style={{ position: 'relative' }}><LockKeyhole size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} /><input required minLength={6} type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="field" placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} style={{ paddingLeft: 38, paddingRight: 42 }} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', top: 11, right: 10, border: 0, padding: 3, color: 'var(--muted)', background: 'transparent' }}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
          {useMock && <label className="field-label">Demo workspace<select className="field" value={role} onChange={(e) => setRole(e.target.value)} style={{ marginTop: 7 }}><option value="customer">Customer · guest portal</option><option value="admin">Administrator · reports & setup</option><option value="waiter">Waiter · floor & orders</option><option value="kitchen">Kitchen · KDS board</option></select></label>}
          {error && <div role="alert" style={{ color: '#c44545', fontSize: 11 }}>{error}</div>}
          <button disabled={busy} className="btn btn-primary" style={{ width: '100%', marginTop: 4 }}>{busy ? 'Signing in…' : 'Sign in'} <ArrowLeft size={14} style={{ transform: 'rotate(180deg)' }} /></button>
        </form>
        <div className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 18, padding: '12px 14px' }}>
          <span className="muted" style={{ fontSize: 11 }}>New to Rasoi Royale?</span>
          <Link to="/register" className="btn btn-quiet" style={{ minHeight: 34, padding: '0 12px', fontSize: 10 }}>Create customer account</Link>
        </div>
        {useMock && <div className="panel" style={{ display: 'flex', alignItems: 'start', gap: 10, marginTop: 14, padding: 13 }}><KeyRound size={15} color="var(--gold)" /><div className="muted" style={{ fontSize: 10, lineHeight: 1.6 }}>Demo mode is on. Use any valid email and a password of 6+ characters, then choose a workspace above.</div></div>}
        <div style={{ marginTop: 22, textAlign: 'center', color: 'var(--muted)', fontSize: 10 }}>Staff member without access? Ask your restaurant administrator.</div>
      </div>
    </main>
  </div>
}
