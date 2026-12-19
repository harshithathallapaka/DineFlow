import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, Phone, ShieldCheck, User } from 'lucide-react'
import toast from 'react-hot-toast'
import { Brand } from '../components/Layout'
import { useApp } from '../context/AppContext'
import { endpoints, useMock } from '../api'

export default function RegisterPage() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const { login } = useApp()
  const navigate = useNavigate()

  const submit = async (event) => {
    event.preventDefault()
    const name = form.name.trim()
    const email = form.email.trim().toLowerCase()
    const phone = form.phone.trim()
    if (name.length < 2) return setError('Please enter your full name (at least 2 characters).')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Please enter a valid email address.')
    if (phone && !/^\+?91?[- ]?[6-9]\d{9}$/.test(phone)) return setError('Enter a valid 10-digit Indian mobile number or leave it blank.')
    if (form.password.length < 8) return setError('Password must be at least 8 characters long.')
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.')

    setBusy(true)
    setError('')
    try {
      if (!useMock) {
        const { data } = await endpoints.register({ name, email, phone, password: form.password })
        if (!data?.token || !data?.user) throw new Error('Registration succeeded, but no session token was returned.')
        if (String(data.user.role || '').toLowerCase() !== 'customer') {
          throw new Error('Public registration can only create customer accounts.')
        }
        login('customer', data.user.email || email, data.token, data.user.name || name, data.user.id || data.user._id, data.user.phone || phone)
        toast.success(`Welcome to Rasoi Royale, ${data.user.name || name}!`)
        navigate('/customer')
      } else {
        login('customer', email, 'mock-session-token', name, null, phone)
        toast.success(`Welcome to Rasoi Royale, ${name}!`)
        navigate('/customer')
      }
    } catch (requestError) {
      const fieldMsg = requestError.response?.data?.errors?.[0]?.msg
      setError(fieldMsg || requestError.message || 'We could not create your account right now.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-shell">
      <aside className="login-image">
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div className="eyebrow" style={{ color: '#E8DCC5' }}>Rasoi Royale · Guest membership</div>
          <h1 className="serif" style={{ maxWidth: 470, margin: '12px 0', color: '#FAF7F0', fontSize: 58, fontWeight: 400, lineHeight: 0.96 }}>
            Dine at your<br />own <i style={{ color: '#E8DCC5' }}>pace.</i>
          </h1>
          <p style={{ maxWidth: 360, color: 'rgba(232,220,197,.82)', fontSize: 12, lineHeight: 1.8 }}>
            Create a personal guest account to track kitchen progress in real time, review past bills, and manage your table bookings effortlessly.
          </p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 26, color: 'rgba(232,220,197,.78)', fontSize: 10 }}>
            <ShieldCheck size={15} color="#E8DCC5" /> Protected guest portal · Encrypted passwords
          </div>
        </div>
        <div style={{ position: 'absolute', top: 28, left: 34, zIndex: 2 }}><Brand light /></div>
        <span style={{ position: 'absolute', right: 28, bottom: 23, color: 'rgba(232,220,197,.45)', fontSize: 9 }}>RASOI ROYALE · DINEFLOW</span>
      </aside>
      <main className="login-content">
        <div className="login-card">
          <Link to="/" className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, marginBottom: 28, fontSize: 10 }}>
            <ArrowLeft size={13} /> Back to Rasoi Royale
          </Link>
          <div className="eyebrow">Create guest account</div>
          <h2 className="serif" style={{ margin: '5px 0 7px', fontSize: 38, fontWeight: 500 }}>Join our dining room.</h2>
          <p className="muted" style={{ marginTop: 0, fontSize: 11 }}>Track orders, billing receipts, and upcoming reservations.</p>

          <form onSubmit={submit} style={{ display: 'grid', gap: 12, marginTop: 22 }}>
            <label className="field-label">
              Full name
              <div style={{ position: 'relative' }}>
                <User size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} />
                <input required className="field" placeholder="Ananya Sharma" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={{ paddingLeft: 38 }} />
              </div>
            </label>
            <label className="field-label">
              Email address
              <div style={{ position: 'relative' }}>
                <Mail size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} />
                <input required type="email" autoComplete="email" className="field" placeholder="you@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} style={{ paddingLeft: 38 }} />
              </div>
            </label>
            <label className="field-label">
              Phone number (optional)
              <div style={{ position: 'relative' }}>
                <Phone size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} />
                <input type="tel" autoComplete="tel" className="field" placeholder="9876543210" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} style={{ paddingLeft: 38 }} />
              </div>
            </label>
            <label className="field-label">
              Password
              <div style={{ position: 'relative' }}>
                <LockKeyhole size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} />
                <input required minLength={8} type={showPassword ? 'text' : 'password'} autoComplete="new-password" className="field" placeholder="At least 8 characters" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} style={{ paddingLeft: 38, paddingRight: 42 }} />
                <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', top: 11, right: 10, border: 0, padding: 3, color: 'var(--muted)', background: 'transparent' }}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>
            <label className="field-label">
              Confirm password
              <div style={{ position: 'relative' }}>
                <LockKeyhole size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} />
                <input required minLength={8} type={showPassword ? 'text' : 'password'} autoComplete="new-password" className="field" placeholder="Repeat your password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} style={{ paddingLeft: 38 }} />
              </div>
            </label>

            {error && <div role="alert" style={{ color: '#c44545', fontSize: 11 }}>{error}</div>}
            <button disabled={busy} className="btn btn-primary" style={{ width: '100%', marginTop: 4 }}>
              {busy ? 'Creating account…' : 'Create Account'} <ArrowLeft size={14} style={{ transform: 'rotate(180deg)' }} />
            </button>
          </form>

          <div className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 18, padding: '12px 14px' }}>
            <span className="muted" style={{ fontSize: 11 }}>Existing users?</span>
            <Link to="/login" className="btn btn-quiet" style={{ minHeight: 34, padding: '0 12px', fontSize: 10 }}>Sign in</Link>
          </div>
        </div>
      </main>
    </div>
  )
}
