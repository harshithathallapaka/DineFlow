import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { CalendarCheck2, CheckCircle2, Clock3, CreditCard, ExternalLink, LogOut, Package, ReceiptText, RefreshCw, ShieldCheck, Sparkles, User, UtensilsCrossed, XCircle } from 'lucide-react'
import toast from 'react-hot-toast'
import { DashboardLayout, PageHeading } from '../components/Layout'
import DishImage from '../components/ui/DishImage'
import Modal from '../components/ui/Modal'
import { useApp } from '../context/AppContext'
import { endpoints } from '../api'
import { formatINR } from '../utils/formatINR'
import { getAuthToken } from '../utils/authSession'

const KOT_STEPS = ['pending', 'preparing', 'ready', 'served']

const formatDateTime = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

const formatReservationDate = (value) => {
  if (!value) return '—'
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
}

const statusTone = (status = '') => {
  const s = String(status).toLowerCase()
  if (['served', 'paid', 'confirmed', 'completed', 'ready', 'accepted', 'verified', 'demo_confirmed', 'recorded'].includes(s)) return 'badge green'
  if (['preparing', 'pending', 'open', 'unpaid', 'seated'].includes(s)) return 'badge amber'
  if (['cancelled', 'rejected', 'void'].includes(s)) return 'badge red'
  return 'badge gold'
}

const paymentStatusLabel = (status = '') => {
  const s = String(status).toLowerCase()
  if (s === 'demo_confirmed') return 'Demo Confirmed'
  if (s === 'recorded') return 'Cash Recorded'
  if (s === 'verified') return 'Verified'
  return status ? status.replaceAll('_', ' ') : 'Paid'
}

export default function CustomerDashboardPage() {
  const { user, login, logout, liveConnected } = useApp()
  const location = useLocation()
  const navigate = useNavigate()

  const section = location.pathname.includes('/customer/orders')
    ? 'orders'
    : location.pathname.includes('/customer/reservations')
      ? 'reservations'
      : location.pathname.includes('/customer/profile')
        ? 'profile'
        : 'overview'

  const [orders, setOrders] = useState([])
  const [requests, setRequests] = useState([])
  const [reservations, setReservations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [orderFilter, setOrderFilter] = useState('all')
  const [selectedOrder, setSelectedOrder] = useState(null)
  const [cancelTarget, setCancelTarget] = useState(null)
  const [cancelling, setCancelling] = useState(false)

  const [profileForm, setProfileForm] = useState({ name: user?.name || '', phone: user?.phone || '' })
  const [savingProfile, setSavingProfile] = useState(false)

  useEffect(() => {
    setProfileForm({ name: user?.name || '', phone: user?.phone || '' })
  }, [user?.name, user?.phone])

  const loadCustomerData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true)
    setError('')
    try {
      const [ordersRes, reservationsRes] = await Promise.all([
        endpoints.customer.orders(),
        endpoints.customer.reservations()
      ])
      const nextOrders = Array.isArray(ordersRes.data?.orders) ? ordersRes.data.orders : []
      const nextRequests = Array.isArray(ordersRes.data?.requests) ? ordersRes.data.requests : []
      const nextReservations = Array.isArray(reservationsRes.data?.items) ? reservationsRes.data.items : Array.isArray(reservationsRes.data) ? reservationsRes.data : []
      setOrders(nextOrders)
      setRequests(nextRequests)
      setReservations(nextReservations)
      setSelectedOrder((current) => current ? nextOrders.find((o) => String(o._id) === String(current._id)) || current : null)
    } catch (err) {
      setError(err.message || 'Unable to load your dining history right now.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadCustomerData()
  }, [loadCustomerData])

  useEffect(() => {
    const onLiveUpdate = () => loadCustomerData({ silent: true })
    window.addEventListener('dineflow-customer-update', onLiveUpdate)
    return () => window.removeEventListener('dineflow-customer-update', onLiveUpdate)
  }, [loadCustomerData])

  const activeOrders = useMemo(() => orders.filter((o) => o.status === 'open' || (o.kotStatus && o.kotStatus !== 'served')), [orders])
  const filteredOrders = useMemo(() => {
    if (orderFilter === 'open') return orders.filter((o) => o.status === 'open')
    if (orderFilter === 'closed') return orders.filter((o) => o.status !== 'open')
    return orders
  }, [orders, orderFilter])

  const totalSpent = useMemo(() => orders.reduce((sum, o) => sum + Number(o.bill?.grandTotal ?? o.subtotal ?? 0), 0), [orders])
  const upcomingReservations = useMemo(() => reservations.filter((r) => ['confirmed', 'seated'].includes(String(r.status).toLowerCase())), [reservations])

  const openOrderDetails = async (order) => {
    setSelectedOrder(order)
    try {
      const { data } = await endpoints.customer.order(order._id)
      if (data?._id) setSelectedOrder(data)
    } catch {
      // Keep list snapshot if detail refresh fails silently
    }
  }

  const handleCancelReservation = async () => {
    if (!cancelTarget?._id) return
    setCancelling(true)
    try {
      await endpoints.customer.cancelReservation(cancelTarget._id)
      toast.success(`Reservation ${cancelTarget.code} cancelled`)
      setCancelTarget(null)
      await loadCustomerData({ silent: true })
    } catch (err) {
      toast.error(err.message || 'Could not cancel this reservation.')
    } finally {
      setCancelling(false)
    }
  }

  const handleSaveProfile = async (event) => {
    event.preventDefault()
    const name = profileForm.name.trim()
    const phone = profileForm.phone.trim()
    if (name.length < 2) return toast.error('Full name must be at least 2 characters.')
    if (phone && !/^\+?91?[- ]?[6-9]\d{9}$/.test(phone)) return toast.error('Enter a valid 10-digit Indian mobile number or leave it blank.')

    setSavingProfile(true)
    try {
      const { data } = await endpoints.updateProfile({ name, phone })
      const updated = data?.user || { ...user, name, phone }
      login('customer', updated.email || user.email, getAuthToken(), updated.name, updated.id || updated._id || user.id, updated.phone ?? phone)
      toast.success('Profile updated')
    } catch (err) {
      toast.error(err.message || 'Could not update profile.')
    } finally {
      setSavingProfile(false)
    }
  }

  const titleBySection = {
    overview: `Welcome, ${(user?.name || 'Guest').split(' ')[0]}`,
    orders: 'Order History & Live Kitchen Tracker',
    reservations: 'Table Reservations',
    profile: 'Your Guest Profile'
  }

  const actions = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <button className="btn btn-quiet" style={{ minHeight: 36, fontSize: 10 }} onClick={() => loadCustomerData()}>
        <RefreshCw size={13} /> Refresh
      </button>
      <Link to="/menu" className="btn btn-primary" style={{ minHeight: 36, fontSize: 11 }}>
        <UtensilsCrossed size={13} /> Order Food
      </Link>
    </div>
  )

  return (
    <DashboardLayout
      role="customer"
      title={titleBySection[section]}
      subtitle={`Signed in as ${user?.email || 'Guest'}${liveConnected ? ' · Real-time order updates active' : ''}`}
      actions={actions}
    >
      {error && (
        <div className="panel" style={{ padding: 16, marginBottom: 18, borderColor: 'rgba(196,69,69,.35)', color: '#c44545', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 12 }}>{error}</span>
          <button className="btn btn-quiet" style={{ minHeight: 34, fontSize: 11 }} onClick={() => loadCustomerData()}>Retry</button>
        </div>
      )}

      {section === 'overview' && (
        <div style={{ display: 'grid', gap: 22 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 16 }}>
            <div className="panel" style={{ padding: 18 }}>
              <div className="eyebrow">Active Kitchen Orders</div>
              <div className="serif" style={{ fontSize: 34, marginTop: 6 }}>{activeOrders.length}</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{requests.filter((r) => r.status === 'pending').length} waiting waiter confirmation</div>
            </div>
            <div className="panel" style={{ padding: 18 }}>
              <div className="eyebrow">Completed & Past Orders</div>
              <div className="serif" style={{ fontSize: 34, marginTop: 6 }}>{orders.length}</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>All dine-in & takeaway tickets</div>
            </div>
            <div className="panel" style={{ padding: 18 }}>
              <div className="eyebrow">Upcoming Bookings</div>
              <div className="serif" style={{ fontSize: 34, marginTop: 6 }}>{upcomingReservations.length}</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{reservations.length} total reservations on file</div>
            </div>
            <div className="panel" style={{ padding: 18 }}>
              <div className="eyebrow">Total Spend</div>
              <div className="serif" style={{ fontSize: 34, marginTop: 6 }}>{formatINR(totalSpent)}</div>
              <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>Includes taxes where billed</div>
            </div>
          </div>

          <div className="panel" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
              <div>
                <div className="eyebrow">Live Dining Tracker</div>
                <h2 className="serif" style={{ margin: '4px 0 0', fontSize: 26 }}>Current Orders & Kitchen Progress</h2>
              </div>
              <Link to="/customer/orders" className="btn btn-quiet" style={{ minHeight: 36, fontSize: 11 }}>
                View all orders <ExternalLink size={13} />
              </Link>
            </div>

            {loading ? (
              <div className="muted" style={{ padding: 24, textAlign: 'center', fontSize: 12 }}>Loading your orders…</div>
            ) : activeOrders.length === 0 && requests.filter((r) => r.status === 'pending').length === 0 ? (
              <div style={{ padding: '26px 16px', textAlign: 'center', border: '1px dashed var(--line)', borderRadius: 14 }}>
                <Package size={24} color="var(--gold)" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 13, fontWeight: 600 }}>No active kitchen orders right now</div>
                <p className="muted" style={{ fontSize: 11, margin: '6px auto 14px', maxWidth: 420 }}>
                  Explore our menu of 44 signature dishes and place a table order to track kitchen preparation live.
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <Link to="/menu" className="btn btn-primary" style={{ minHeight: 38, fontSize: 11 }}>Browse Menu</Link>
                  <Link to="/reserve" className="btn btn-quiet" style={{ minHeight: 38, fontSize: 11 }}>Reserve a Table</Link>
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 14 }}>
                {requests.filter((r) => r.status === 'pending').map((reqItem) => (
                  <div key={reqItem._id} className="panel" style={{ padding: 16, background: 'var(--bg)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <div>
                        <span className="badge amber">Awaiting Waiter Approval</span>
                        <span style={{ marginLeft: 10, fontSize: 12, fontWeight: 600 }}>
                          Table {reqItem.table?.number || reqItem.table?.name || 'Table'} · {reqItem.items?.length || 0} items
                        </span>
                      </div>
                      <strong className="serif" style={{ fontSize: 20 }}>{formatINR(reqItem.subtotal || 0)}</strong>
                    </div>
                    <div className="muted" style={{ fontSize: 11, marginTop: 8 }}>
                      {(reqItem.items || []).map((it) => `${it.qty}× ${it.name}`).join(', ')}
                    </div>
                  </div>
                ))}

                {activeOrders.map((order) => {
                  const stepIdx = Math.max(0, KOT_STEPS.indexOf(String(order.kotStatus || 'pending').toLowerCase()))
                  return (
                    <div key={order._id} className="panel" style={{ padding: 18, background: 'var(--bg)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13 }}>Order #{String(order._id).slice(-6).toUpperCase()}</strong>
                            <span className={statusTone(order.kotStatus || order.status)}>{order.kotStatus || order.status}</span>
                            {order.payment && <span className={statusTone(order.payment.paymentStatus)}>{order.payment.method?.toUpperCase()} · {paymentStatusLabel(order.payment.paymentStatus)}</span>}
                          </div>
                          <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                            Table {order.table?.number || order.table?.name || 'Takeaway'} · {formatDateTime(order.createdAt)}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <strong className="serif" style={{ fontSize: 22 }}>{formatINR(order.bill?.grandTotal ?? order.subtotal ?? 0)}</strong>
                          <button className="btn btn-quiet" style={{ minHeight: 34, fontSize: 11 }} onClick={() => openOrderDetails(order)}>Details</button>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginTop: 14 }}>
                        {KOT_STEPS.map((st, idx) => {
                          const done = idx <= stepIdx
                          return (
                            <div key={st} style={{ textAlign: 'center' }}>
                              <div style={{ height: 5, borderRadius: 99, background: done ? 'var(--emerald, #173F35)' : 'var(--line)' }} />
                              <div style={{ marginTop: 5, fontSize: 10, fontWeight: done ? 700 : 500, color: done ? 'var(--text)' : 'var(--muted)', textTransform: 'capitalize' }}>{st}</div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="panel" style={{ padding: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
              <div>
                <div className="eyebrow">Bookings</div>
                <h2 className="serif" style={{ margin: '4px 0 0', fontSize: 26 }}>Recent Reservations</h2>
              </div>
              <Link to="/customer/reservations" className="btn btn-quiet" style={{ minHeight: 36, fontSize: 11 }}>
                Manage bookings <ExternalLink size={13} />
              </Link>
            </div>
            {reservations.length === 0 ? (
              <div className="muted" style={{ fontSize: 12 }}>No reservations found under your account yet. <Link to="/reserve" style={{ color: 'var(--gold)', textDecoration: 'underline' }}>Book a table</Link>.</div>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {reservations.slice(0, 3).map((res) => (
                  <div key={res._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--line)', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>{res.code}</strong>
                        <span className={statusTone(res.status)}>{res.status}</span>
                      </div>
                      <div className="muted" style={{ fontSize: 11, marginTop: 3 }}>
                        {formatReservationDate(res.date)} · {res.slot} · {res.partySize} guests {res.table ? `· Table ${res.table.number || res.table.name}` : ''}
                      </div>
                    </div>
                    {res.status === 'confirmed' && (
                      <button className="btn btn-quiet" style={{ minHeight: 34, fontSize: 10, color: '#c44545' }} onClick={() => setCancelTarget(res)}>
                        Cancel booking
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'orders' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <PageHeading
            eyebrow="Customer orders"
            title="Your Order History"
            copy="Every dish ordered under your Rasoi Royale account, with real-time kitchen status and billing receipts."
            right={
              <div style={{ display: 'flex', gap: 8 }}>
                {['all', 'open', 'closed'].map((filterKey) => (
                  <button
                    key={filterKey}
                    className={`btn ${orderFilter === filterKey ? 'btn-primary' : 'btn-quiet'}`}
                    style={{ minHeight: 34, fontSize: 10, textTransform: 'capitalize' }}
                    onClick={() => setOrderFilter(filterKey)}
                  >
                    {filterKey === 'all' ? `All (${orders.length})` : filterKey}
                  </button>
                ))}
              </div>
            }
          />

          {requests.length > 0 && (
            <div className="panel" style={{ padding: 18 }}>
              <div className="eyebrow" style={{ marginBottom: 10 }}>Table Order Requests</div>
              <div style={{ display: 'grid', gap: 10 }}>
                {requests.map((reqItem) => (
                  <div key={reqItem._id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 14px', borderRadius: 12, border: '1px solid var(--line)', flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: 12 }}>Request #{String(reqItem._id).slice(-6).toUpperCase()}</strong>
                        <span className={statusTone(reqItem.status)}>{reqItem.status}</span>
                      </div>
                      <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>
                        {(reqItem.items || []).map((it) => `${it.qty}× ${it.name}`).join(', ')} · {formatDateTime(reqItem.createdAt)}
                      </div>
                      {reqItem.rejectionReason && <div style={{ color: '#c44545', fontSize: 11, marginTop: 4 }}>Reason: {reqItem.rejectionReason}</div>}
                    </div>
                    <strong className="serif" style={{ fontSize: 20 }}>{formatINR(reqItem.subtotal || 0)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          {loading ? (
            <div className="panel muted" style={{ padding: 30, textAlign: 'center', fontSize: 12 }}>Loading your orders…</div>
          ) : filteredOrders.length === 0 ? (
            <div className="panel" style={{ padding: 32, textAlign: 'center' }}>
              <ReceiptText size={26} color="var(--gold)" style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 14, fontWeight: 600 }}>No orders in this view</div>
              <p className="muted" style={{ fontSize: 11, margin: '6px 0 14px' }}>Place an order from our digital menu while signed in to see it appear here instantly.</p>
              <Link to="/menu" className="btn btn-primary" style={{ minHeight: 38, fontSize: 11 }}>Explore Digital Menu</Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 14 }}>
              {filteredOrders.map((order) => {
                const payable = order.bill?.grandTotal ?? order.subtotal ?? 0
                return (
                  <div key={order._id} className="panel" style={{ padding: 18 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: 14 }}>Order #{String(order._id).slice(-6).toUpperCase()}</strong>
                          <span className={statusTone(order.status)}>{order.status}</span>
                          {order.kotStatus && <span className={statusTone(order.kotStatus)}>Kitchen: {order.kotStatus}</span>}
                          {order.bill && <span className={statusTone(order.bill.status)}>Bill: {order.bill.status}</span>}
                          {order.payment && <span className={statusTone(order.payment.paymentStatus)}>{order.payment.method?.toUpperCase()} · {paymentStatusLabel(order.payment.paymentStatus)}</span>}
                        </div>
                        <div className="muted" style={{ fontSize: 11, marginTop: 5 }}>
                          {formatDateTime(order.createdAt)} · Table {order.table?.number || order.table?.name || 'Takeaway'}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="serif" style={{ fontSize: 24 }}>{formatINR(payable)}</div>
                        <div className="muted" style={{ fontSize: 10 }}>Subtotal: {formatINR(order.subtotal || 0)}</div>
                      </div>
                    </div>

                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                      <div className="muted" style={{ fontSize: 12 }}>
                        {(order.items || []).map((item) => `${item.qty}× ${item.name}`).join(' · ')}
                      </div>
                      <button className="btn btn-quiet" style={{ minHeight: 34, fontSize: 11 }} onClick={() => openOrderDetails(order)}>
                        View receipt &amp; status
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {section === 'reservations' && (
        <div style={{ display: 'grid', gap: 20 }}>
          <PageHeading
            eyebrow="Table reservations"
            title="Your Bookings"
            copy="View upcoming dining reservations, booking codes, assigned tables, and cancel confirmed bookings if your plans change."
            right={<Link to="/reserve" className="btn btn-primary" style={{ minHeight: 38, fontSize: 11 }}>New Reservation</Link>}
          />

          {loading ? (
            <div className="panel muted" style={{ padding: 30, textAlign: 'center', fontSize: 12 }}>Loading reservations…</div>
          ) : reservations.length === 0 ? (
            <div className="panel" style={{ padding: 32, textAlign: 'center' }}>
              <CalendarCheck2 size={26} color="var(--gold)" style={{ marginBottom: 8 }} />
              <div style={{ fontSize: 14, fontWeight: 600 }}>No reservations yet</div>
              <p className="muted" style={{ fontSize: 11, margin: '6px 0 14px' }}>Reserve a table online to receive a confirmation code immediately.</p>
              <Link to="/reserve" className="btn btn-primary" style={{ minHeight: 38, fontSize: 11 }}>Book a Table</Link>
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
              {reservations.map((res) => (
                <div key={res._id} className="panel" style={{ padding: 18, display: 'grid', gap: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 15, letterSpacing: '.04em' }}>{res.code}</strong>
                    <span className={statusTone(res.status)}>{res.status}</span>
                  </div>
                  <div style={{ display: 'grid', gap: 4, fontSize: 12 }}>
                    <div><span className="muted">Date:</span> <strong>{formatReservationDate(res.date)}</strong></div>
                    <div><span className="muted">Time slot:</span> <strong>{res.slot}</strong></div>
                    <div><span className="muted">Party size:</span> <strong>{res.partySize} guests</strong></div>
                    <div><span className="muted">Table:</span> <strong>{res.table ? `${res.table.number || res.table.name}` : 'Assigned on arrival'}</strong></div>
                    {res.notes && <div><span className="muted">Notes:</span> {res.notes}</div>}
                  </div>
                  {res.status === 'confirmed' && (
                    <button className="btn btn-quiet" style={{ minHeight: 36, fontSize: 11, color: '#c44545', justifyContent: 'center' }} onClick={() => setCancelTarget(res)}>
                      <XCircle size={14} /> Cancel reservation
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'profile' && (
        <div style={{ display: 'grid', gap: 20, maxWidth: 620 }}>
          <PageHeading
            eyebrow="Account settings"
            title="Guest Profile"
            copy="Keep your contact details up to date for faster table reservations and order updates."
          />

          <form onSubmit={handleSaveProfile} className="panel" style={{ padding: 22, display: 'grid', gap: 14 }}>
            <label className="field-label">
              Full name
              <input required className="field" value={profileForm.name} onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })} />
            </label>
            <label className="field-label">
              Email address
              <input disabled className="field" value={user?.email || ''} style={{ opacity: 0.75 }} />
            </label>
            <label className="field-label">
              Mobile number
              <input type="tel" className="field" placeholder="9876543210" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} />
            </label>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, paddingTop: 6, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11 }} className="muted">
                <ShieldCheck size={14} color="var(--gold)" /> Role: Customer account
              </div>
              <button disabled={savingProfile} className="btn btn-primary" style={{ minHeight: 40, fontSize: 11 }}>
                {savingProfile ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </form>

          <div className="panel" style={{ padding: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 600 }}>Sign out of Rasoi Royale</div>
              <div className="muted" style={{ fontSize: 11 }}>Ends your current browser session securely.</div>
            </div>
            <button className="btn btn-quiet" style={{ color: '#c44545', minHeight: 38 }} onClick={() => { logout(); navigate('/') }}>
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      )}

      <Modal open={Boolean(selectedOrder)} onClose={() => setSelectedOrder(null)} ariaLabel="Order receipt and details">
        {selectedOrder && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div>
                <div className="eyebrow">Order #{String(selectedOrder._id).slice(-6).toUpperCase()}</div>
                <h3 className="serif" style={{ margin: '4px 0 0', fontSize: 28 }}>Receipt &amp; Kitchen Status</h3>
                <div className="muted" style={{ fontSize: 11, marginTop: 4 }}>{formatDateTime(selectedOrder.createdAt)} · Table {selectedOrder.table?.number || selectedOrder.table?.name || 'Takeaway'}</div>
              </div>
              <span className={statusTone(selectedOrder.kotStatus || selectedOrder.status)}>{selectedOrder.kotStatus || selectedOrder.status}</span>
            </div>

            <div style={{ display: 'grid', gap: 10, maxHeight: 240, overflowY: 'auto' }}>
              {(selectedOrder.items || []).map((item, idx) => (
                <div key={item._id || `${item.name}-${idx}`} style={{ display: 'flex', alignItems: 'center', gap: 12, paddingBottom: 8, borderBottom: '1px solid var(--line)' }}>
                  <DishImage item={item} alt={item.name} width={160} style={{ width: 48, height: 48, borderRadius: 10 }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{item.qty}× {item.name}</div>
                    {item.notes && <div className="muted" style={{ fontSize: 10 }}>Note: {item.notes}</div>}
                  </div>
                  <strong style={{ fontSize: 12 }}>{formatINR(Number(item.price || 0) * Number(item.qty || 1))}</strong>
                </div>
              ))}
            </div>

            {selectedOrder.notes && (
              <div className="panel" style={{ padding: 10, fontSize: 11 }}>
                <strong>Order notes:</strong> {selectedOrder.notes}
              </div>
            )}

            <div className="panel" style={{ padding: 14, display: 'grid', gap: 6, fontSize: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Subtotal</span><span>{formatINR(selectedOrder.bill?.subtotal ?? selectedOrder.subtotal ?? 0)}</span></div>
              {selectedOrder.bill && (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">GST ({selectedOrder.bill.gstRate || 5}%)</span><span>{formatINR(selectedOrder.bill.gstAmount || 0)}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Service charge</span><span>{formatINR(selectedOrder.bill.serviceCharge || 0)}</span></div>
                  {Number(selectedOrder.bill.discount || 0) > 0 && <div style={{ display: 'flex', justifyContent: 'space-between', color: '#2b8a5c' }}><span>Discount</span><span>-{formatINR(selectedOrder.bill.discount)}</span></div>}
                </>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--line)', paddingTop: 8, fontWeight: 700, fontSize: 14 }}>
                <span>Final Amount</span>
                <span>{formatINR(selectedOrder.bill?.grandTotal ?? selectedOrder.subtotal ?? 0)}</span>
              </div>
            </div>

            {selectedOrder.payment && (
              <div className="panel" style={{ padding: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <CreditCard size={15} color="var(--gold)" />
                  <span>Paid via <strong style={{ textTransform: 'uppercase' }}>{selectedOrder.payment.method}</strong></span>
                  {selectedOrder.payment.reference && <span className="muted">({selectedOrder.payment.reference})</span>}
                </div>
                <span className={statusTone(selectedOrder.payment.paymentStatus)}>{paymentStatusLabel(selectedOrder.payment.paymentStatus)}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" style={{ minHeight: 38 }} onClick={() => setSelectedOrder(null)}>Close</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} ariaLabel="Cancel reservation confirmation">
        {cancelTarget && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div className="eyebrow">Cancel reservation</div>
            <h3 className="serif" style={{ margin: 0, fontSize: 28 }}>Release booking {cancelTarget.code}?</h3>
            <p className="muted" style={{ margin: 0, fontSize: 12, lineHeight: 1.6 }}>
              This cancels your table for {formatReservationDate(cancelTarget.date)} at {cancelTarget.slot} ({cancelTarget.partySize} guests).
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button className="btn btn-quiet" onClick={() => setCancelTarget(null)}>Keep booking</button>
              <button disabled={cancelling} className="btn btn-primary" style={{ background: '#c44545', color: '#FAF7F0' }} onClick={handleCancelReservation}>
                {cancelling ? 'Cancelling…' : 'Confirm cancel'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DashboardLayout>
  )
}
