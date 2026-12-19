import { Component, Suspense, lazy, useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Toaster, toast } from 'react-hot-toast'
import { useApp } from './context/AppContext'
import { endpoints } from './api'

const CustomerPage = lazy(() => import('./pages/CustomerPage'))
const ReservationPage = lazy(() => import('./pages/ReservationPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const WaiterPage = lazy(() => import('./pages/WaiterPage'))
const KitchenPage = lazy(() => import('./pages/KitchenPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const CustomerDashboardPage = lazy(() => import('./pages/CustomerDashboardPage'))

function ProtectedRoute({ roles, children }) {
  const { user, authLoading } = useApp()
  const location = useLocation()
  const denied = Boolean(!authLoading && user && roles && !roles.includes(user.role))
  useEffect(() => {
    if (denied) toast.error('Access denied for your current role.', { id: 'role-access-denied' })
  }, [denied])
  if (authLoading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (denied) return <Navigate to={`/${user.role}`} replace />
  return children
}

class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, errorInfo) {
    console.error('Page render failed:', error, errorInfo.componentStack)
  }

  render() {
    if (this.state.error) {
      return <main className="loading-screen" role="alert">
        <section className="panel" style={{ width: 'min(520px, 100%)', padding: 28, textAlign: 'center' }}>
          <div className="eyebrow">Something went wrong</div>
          <h1 className="serif" style={{ fontSize: 30 }}>This page couldn’t load.</h1>
          <p className="muted">{this.state.error.message || 'An unexpected error occurred.'}</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>Reload</button>
        </section>
      </main>
    }
    return this.props.children
  }
}

function LoadingScreen() {
  return <main className="loading-screen" aria-busy="true" aria-label="Loading page">
    <div className="loading-skeleton"><div className="skeleton-line short" /><div className="skeleton-line title" /><div className="skeleton-line" /><div className="skeleton-cards"><span /><span /><span /></div></div>
  </main>
}

export default function App() {
  const { theme } = useApp()
  const location = useLocation()
  const [serverOffline, setServerOffline] = useState(false)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    let active = true
    const checkServer = async () => {
      try {
        const { data } = await endpoints.health()
        if (active) setServerOffline(data?.success !== true || data?.db !== 'connected')
      } catch {
        if (active) setServerOffline(true)
      }
    }
    checkServer()
    const interval = window.setInterval(checkServer, 15000)
    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [])

  return (
    <>
      <Toaster position="top-right" toastOptions={{ style: { background: 'var(--surface)', color: 'var(--text)', border: '1px solid var(--line)' } }} />
      {serverOffline && <div role="status" style={{ position: 'fixed', top: 12, left: '50%', zIndex: 10000, transform: 'translateX(-50%)', padding: '7px 12px', border: '1px solid rgba(226,126,137,.45)', borderRadius: 999, color: '#f5f1e8', background: '#642f35', fontSize: 11, boxShadow: '0 4px 16px rgba(0,0,0,.2)' }}>Server offline</div>}
      <ErrorBoundary>
        <Suspense fallback={<LoadingScreen />}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<CustomerPage />} />
            <Route path="/menu" element={<CustomerPage menuMode />} />
            <Route path="/reserve" element={<ReservationPage />} />
            <Route path="/reservation/manage" element={<ReservationPage manageMode />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/customer/*" element={<ProtectedRoute roles={['customer']}><CustomerDashboardPage /></ProtectedRoute>} />
            <Route path="/admin/*" element={<ProtectedRoute roles={['admin']}><AdminPage /></ProtectedRoute>} />
            <Route path="/waiter/*" element={<ProtectedRoute roles={['waiter']}><WaiterPage /></ProtectedRoute>} />
            <Route path="/kitchen/*" element={<ProtectedRoute roles={['kitchen']}><KitchenPage /></ProtectedRoute>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
    </>
  )
}