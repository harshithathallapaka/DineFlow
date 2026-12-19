import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { Activity, Bell, CalendarCheck2, ChefHat, CircleHelp, Command, LayoutDashboard, LogOut, Menu as MenuIcon, Moon, ReceiptText, Search, Settings2, Sun, User, UtensilsCrossed, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { useApp } from '../context/AppContext'
import Modal from './ui/Modal'

export const Brand = ({ light = false }) => (
  <Link to="/" className="sidebar-brand" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
    <span style={{ display: 'grid', width: 34, height: 34, placeItems: 'center', borderRadius: 11, background: 'linear-gradient(135deg,#173F35,#215749)', color: '#E8DCC5', border: '1px solid rgba(185,107,69,.45)' }}>
      <UtensilsCrossed size={17} strokeWidth={1.8} />
    </span>
    <span className="brand-name" style={{ fontSize: 16, fontWeight: 700, letterSpacing: '-.04em', color: light ? '#FAF7F0' : 'var(--text)' }}>
      Rasoi <span style={{ color: light ? '#E8DCC5' : '#B96B45' }}>Royale</span>
    </span>
  </Link>
)

export function PublicHeader({ overlay = false }) {
  const { theme, toggleTheme, language, toggleLanguage, user } = useApp()
  const [mobileOpen, setMobileOpen] = useState(false)
  const navColor = overlay ? 'rgba(250,247,240,.88)' : 'var(--text)'
  return <header className={`public-nav ${overlay ? '' : 'public-nav--solid'}`}>
    <Brand light={overlay} />
    <nav className="nav-links" style={{ display: 'flex', alignItems: 'center', gap: 24, color: navColor, fontSize: 12 }}>
      <Link to="/menu">Menu</Link>
      <Link to="/reserve">Reservations</Link>
      <Link to="/reservation/manage">Manage booking</Link>
      <a href="/#story">Our story</a>
      <a href="/#visit">Visit us</a>
    </nav>
    <div className="public-nav-actions" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <button className="btn btn-quiet" style={{ minHeight: 38, padding: '0 10px', fontSize: 10, color: navColor, borderColor: overlay ? 'rgba(232,220,197,.28)' : 'var(--line)' }} onClick={toggleLanguage} aria-label="Change language">{language === 'en' ? 'हिंदी' : 'EN'}</button>
      <button aria-label="Toggle theme" className="icon-btn" style={overlay ? { color: '#FAF7F0', borderColor: 'rgba(232,220,197,.28)', background: 'rgba(23,63,53,.45)' } : undefined} onClick={toggleTheme}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
      {user?.role ? (
        <Link to={`/${user.role}`} className="btn btn-quiet public-nav-account" style={{ minHeight: 38, padding: '0 11px', fontSize: 11, color: navColor, borderColor: overlay ? 'rgba(232,220,197,.28)' : 'var(--line)' }}>
          <User size={14} /> <span className="public-account-label">My Account</span>
        </Link>
      ) : (
        <Link to="/login" className="btn btn-quiet public-nav-account" style={{ minHeight: 38, padding: '0 11px', fontSize: 11, color: navColor, borderColor: overlay ? 'rgba(232,220,197,.28)' : 'var(--line)' }}>
          Sign in
        </Link>
      )}
      <Link to="/reserve" className="btn btn-primary public-reserve-cta" style={{ minHeight: 38, fontSize: 11 }}>Reserve a table</Link>
      <button aria-label="Open navigation menu" className="icon-btn public-mobile-btn" style={overlay ? { color: '#FAF7F0', borderColor: 'rgba(232,220,197,.28)', background: 'rgba(23,63,53,.45)' } : undefined} onClick={() => setMobileOpen(true)}><MenuIcon size={16} /></button>
    </div>
    <Modal open={mobileOpen} onClose={() => setMobileOpen(false)} ariaLabel="Site navigation">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <Brand />
        <button className="icon-btn" aria-label="Close navigation menu" onClick={() => setMobileOpen(false)}><X size={15} /></button>
      </div>
      <nav style={{ display: 'grid', gap: 6 }}>
        <Link to="/menu" className="nav-link" onClick={() => setMobileOpen(false)}>Menu</Link>
        <Link to="/reserve" className="nav-link" onClick={() => setMobileOpen(false)}>Reservations</Link>
        <Link to="/reservation/manage" className="nav-link" onClick={() => setMobileOpen(false)}>Manage booking</Link>
        <a href="/#story" className="nav-link" onClick={() => setMobileOpen(false)}>Our story</a>
        <a href="/#visit" className="nav-link" onClick={() => setMobileOpen(false)}>Visit us</a>
        {user?.role ? (
          <Link to={`/${user.role}`} className="btn btn-primary" style={{ marginTop: 8 }} onClick={() => setMobileOpen(false)}>Open My Account</Link>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 8 }}>
            <Link to="/login" className="btn btn-quiet" onClick={() => setMobileOpen(false)}>Sign in</Link>
            <Link to="/register" className="btn btn-primary" onClick={() => setMobileOpen(false)}>Register</Link>
          </div>
        )}
      </nav>
    </Modal>
  </header>
}

const roleNav = {
  admin: [
    { label: 'Overview', path: '/admin', icon: LayoutDashboard },
    { label: 'Menu management', path: '/admin/menu', icon: UtensilsCrossed },
    { label: 'Tables & QR', path: '/admin/tables', icon: MenuIcon },
    { label: 'Reservations', path: '/admin/reservations', icon: Bell },
    { label: 'Staff', path: '/admin/staff', icon: Activity },
    { label: 'Inventory', path: '/admin/inventory', icon: ChefHat },
    { label: 'Sales reports', path: '/admin/reports', icon: LayoutDashboard }
  ],
  waiter: [
    { label: 'Floor plan', path: '/waiter', icon: LayoutDashboard },
    { label: 'New order', path: '/waiter/order', icon: UtensilsCrossed },
    { label: 'Customer requests', path: '/waiter/requests', icon: Bell },
    { label: 'Active orders', path: '/waiter/orders', icon: Activity },
    { label: 'Billing', path: '/waiter/billing', icon: Settings2 },
    { label: 'Reservations', path: '/waiter/reservations', icon: Bell }
  ],
  kitchen: [
    { label: 'Kitchen display', path: '/kitchen', icon: ChefHat }
  ],
  customer: [
    { label: 'Overview', path: '/customer', icon: LayoutDashboard },
    { label: 'Order history', path: '/customer/orders', icon: ReceiptText },
    { label: 'Reservations', path: '/customer/reservations', icon: CalendarCheck2 },
    { label: 'Profile', path: '/customer/profile', icon: User }
  ]
}

export function DashboardLayout({ role = 'admin', title, subtitle, children, actions }) {
  const { theme, toggleTheme, user, logout, pendingRequestCount = 0 } = useApp()
  const location = useLocation()
  const navigate = useNavigate()
  const [palette, setPalette] = useState(false)
  const [mobileMenu, setMobileMenu] = useState(false)
  const links = roleNav[role] || roleNav.admin
  const root = `/${role}`
  useEffect(() => {
    const handler = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPalette((open) => !open)
      }
      if (event.key === 'Escape') setPalette(false)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
  const paletteItems = [...links, { label: 'Open guest menu', path: '/menu', icon: Search }, { label: 'Make a reservation', path: '/reserve', icon: Bell }]
  return <div className="app-layout">
    <aside className="side-nav">
      <Brand />
      <div className="side-caption eyebrow" style={{ margin: '38px 10px 12px' }}>Workspace</div>
      <nav style={{ display: 'grid', gap: 4 }}>
        {links.map(({ label, path, icon: Icon }) => {
          const active = path === root ? location.pathname === root : location.pathname.startsWith(path)
          return <NavLink key={path} to={path} end={path === root} className={`nav-link ${active ? 'active' : ''}`} aria-label={label} aria-current={active ? 'page' : undefined}>
            <Icon size={16} strokeWidth={1.8} /><span className="nav-text">{label}</span>
            {label === 'Customer requests' && pendingRequestCount > 0 && <span className="request-nav-count" aria-label={`${pendingRequestCount} pending customer requests`}>{pendingRequestCount}</span>}
          </NavLink>
        })}
      </nav>
      <div className="side-caption eyebrow" style={{ margin: '30px 10px 12px' }}>Support</div>
      <a className="nav-link" href="mailto:hello@dineflow.app" aria-label="Help centre"><CircleHelp size={16} /><span className="nav-text">Help centre</span></a>
      <div style={{ flex: 1 }} />
      <div className="panel" style={{ padding: 14, marginBottom: 16, background: 'linear-gradient(145deg,var(--gold-bg),transparent)' }}>
        <div className="eyebrow">Today's service</div>
        <div style={{ marginTop: 8, fontFamily: 'Cormorant Garamond,serif', fontSize: 21 }}>Looking good.</div>
        <div className="muted" style={{ fontSize: 10, marginTop: 3 }}>All systems operational</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginTop: 13, fontSize: 10 }}><span className="pulse-dot" /> Live updates on</div>
      </div>
      <div className="sidebar-footer" style={{ display: 'flex', alignItems: 'center', gap: 10, borderTop: '1px solid var(--line)', paddingTop: 15 }}>
        <div style={{ display: 'grid', width: 34, height: 34, placeItems: 'center', borderRadius: 11, background: 'var(--gold-bg)', color: 'var(--gold)', fontSize: 11, fontWeight: 700 }}>{(user?.name || 'RR').slice(0, 2).toUpperCase()}</div>
        <div className="profile-name" style={{ minWidth: 0, flex: 1 }}>
          <div style={{ overflow: 'hidden', fontSize: 11, fontWeight: 600, textOverflow: 'ellipsis' }}>{user?.name || 'Restaurant team'}</div>
          <div className="muted" style={{ marginTop: 3, fontSize: 9, textTransform: 'capitalize' }}>{role} account</div>
        </div>
        <button aria-label="Sign out" className="icon-btn" style={{ width: 30, height: 30, border: 0 }} onClick={() => { logout(); navigate('/') }}><LogOut size={14} /></button>
      </div>
    </aside>
    <main className="main-area">
      <header className={`topbar ${role === 'customer' ? 'topbar--customer' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button aria-label="Open workspace menu" className="icon-btn mobile-menu-btn" onClick={() => setMobileMenu(true)}><MenuIcon size={16} /></button>
          <div>
            <div style={{ fontFamily: 'Cormorant Garamond,serif', fontSize: 23, lineHeight: 1 }}>{title}</div>
            {subtitle && <div className="muted" style={{ marginTop: 5, fontSize: 10 }}>{subtitle}</div>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
          {actions}
          <button aria-label="Quick search (Ctrl K)" className="btn btn-quiet" style={{ minHeight: 36, padding: '0 10px', fontSize: 10 }} onClick={() => setPalette(true)}><Search size={14} /><span className="desktop-search">Search</span><kbd style={{ padding: '2px 5px', border: '1px solid var(--line)', borderRadius: 4, color: 'var(--muted)' }}>⌘K</kbd></button>
          <button aria-label="Toggle theme" className="icon-btn" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button>
          <button aria-label="Notifications" className="icon-btn" onClick={() => toast('You’re all caught up.', { icon: '✳' })}><Bell size={15} /></button>
        </div>
      </header>
      <div className="page-content">{children}</div>
      <nav className="mobile-bottom-nav">
        {links.slice(0, 4).map(({ label, path, icon: Icon }) => <NavLink key={path} to={path} end={path === root} className={({ isActive }) => isActive ? 'active' : ''}><Icon size={17} /><span>{label.split(' ')[0]}</span>{label === 'Customer requests' && pendingRequestCount > 0 && <span className="mobile-request-count">{pendingRequestCount}</span>}</NavLink>)}
      </nav>
    </main>
    <Modal open={mobileMenu} onClose={() => setMobileMenu(false)} ariaLabel="Workspace menu">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <Brand />
        <button className="icon-btn" aria-label="Close workspace menu" onClick={() => setMobileMenu(false)}><X size={15} /></button>
      </div>
      <nav style={{ display: 'grid', gap: 5 }}>
        {links.map(({ label, path, icon: Icon }) => {
          const active = path === root ? location.pathname === root : location.pathname.startsWith(path)
          return <NavLink key={path} to={path} end={path === root} onClick={() => setMobileMenu(false)} className={`nav-link ${active ? 'active' : ''}`}>
            <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
            {label === 'Customer requests' && pendingRequestCount > 0 && <span className="request-nav-count">{pendingRequestCount}</span>}
          </NavLink>
        })}
      </nav>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600 }}>{user?.name || 'Restaurant team'}</div>
          <div className="muted" style={{ fontSize: 10, textTransform: 'capitalize' }}>{role} account</div>
        </div>
        <button className="btn btn-quiet" style={{ color: '#e27e89' }} onClick={() => { setMobileMenu(false); logout(); navigate('/login') }}><LogOut size={14} /> Sign out</button>
      </div>
    </Modal>
    <Modal open={palette} onClose={() => setPalette(false)} ariaLabel="Quick navigation">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 16, borderBottom: '1px solid var(--line)' }}><Command size={16} color="var(--gold)" /><input autoFocus className="field" placeholder="Jump to a page…" style={{ border: 0, background: 'transparent' }} onKeyDown={(event) => {
          if (event.key === 'Enter') {
            const match = paletteItems.find((item) => item.label.toLowerCase().includes(event.currentTarget.value.toLowerCase()))
            if (match) { navigate(match.path); setPalette(false) }
          }
        }} /><button className="icon-btn" aria-label="Close quick search" onClick={() => setPalette(false)}><X size={15} /></button></div>
        {paletteItems.map(({ label, path, icon: Icon }) => <button key={path} onClick={() => { navigate(path); setPalette(false) }} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 12, border: 0, borderBottom: '1px solid var(--line)', padding: '13px 18px', color: 'var(--text)', background: 'transparent', textAlign: 'left', fontSize: 12 }}><Icon size={15} color="var(--muted)" />{label}<span style={{ marginLeft: 'auto', color: 'var(--muted)', fontSize: 10 }}>↵</span></button>)}
    </Modal>
  </div>
}

export function PageHeading({ eyebrow, title, copy, right }) {
  return <div style={{ display: 'flex', alignItems: 'end', justifyContent: 'space-between', gap: 16, marginBottom: 23 }}>
    <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1 className="serif" style={{ margin: '4px 0 0', fontSize: 33, fontWeight: 500 }}>{title}</h1>{copy && <div className="muted" style={{ marginTop: 5, fontSize: 11 }}>{copy}</div>}</div>{right}
  </div>
}
