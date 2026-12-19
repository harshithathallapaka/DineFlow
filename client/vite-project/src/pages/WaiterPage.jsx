import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Check, Minus, Plus, Search, Users, UtensilsCrossed, WalletCards } from 'lucide-react'
import toast from 'react-hot-toast'
import { DashboardLayout, PageHeading } from '../components/Layout'
import Modal from '../components/ui/Modal'
import DishImage from '../components/ui/DishImage'
import { useApp } from '../context/AppContext'
import { endpoints, useMock } from '../api'
import { formatINR } from '../utils/formatINR'
import { calcBill } from '../utils/calcBill'
import { INSTRUCTION_PRESETS } from '../utils/constants'
import CustomerRequests from './CustomerRequests'

const tableColors = { Available: 'green', Reserved: 'gold', Occupied: 'amber', 'Needs bill': 'red' }
const defaultZones = ['Main Hall', 'Garden', 'Family Booth']

function FloorPlan({ tables = [], reservations = [], activeOrders = [], pendingRequests = [], onSeat, onReleaseTable, onBill, onOrderForTable, onOpenRequest, onUpdateReservationStatus }) {
  const [filter, setFilter] = useState('All')
  const [seating, setSeating] = useState(null)
  const [guestCount, setGuestCount] = useState(2)
  const [reservationCode, setReservationCode] = useState('')
  const [activeTableModal, setActiveTableModal] = useState(null)
  const [selectedReservation, setSelectedReservation] = useState(null)
  const [updatingReservation, setUpdatingReservation] = useState(false)
  const [releasingTable, setReleasingTable] = useState(false)

  const safeTables = Array.isArray(tables) ? tables.filter(Boolean) : []
  const safeReservations = Array.isArray(reservations) ? reservations.filter(Boolean) : []
  const safeOrders = Array.isArray(activeOrders) ? activeOrders.filter(Boolean) : []
  const filtered = safeTables.filter((table) => filter === 'All' || table?.status === filter)
  const zones = useMemo(() => [...new Set([...defaultZones, ...safeTables.map((t) => t?.zone).filter(Boolean)])], [safeTables])

  const openSeatModal = (table) => {
    setSeating(table)
    setGuestCount(Math.min(2, Number(table?.seats) || 2))
    const matchingRes = safeReservations.find((r) => r.table === table.name && (r.status === 'Confirmed' || r.status === 'confirmed'))
    setReservationCode(matchingRes?.code || '')
  }

  const confirmSeat = async () => {
    if (!seating) return
    try {
      await onSeat(seating.id, guestCount, reservationCode.trim())
      setSeating(null)
      setReservationCode('')
      toast.success(`${seating.name} is ready for your guests`)
    } catch (error) {
      toast.error(error.message || 'Could not seat this party.')
    }
  }

  const handleTableClick = (table) => {
    if (table.status === 'Needs bill') return onBill(table)
    if (table.status === 'Available' || table.status === 'Reserved') return openSeatModal(table)
    setActiveTableModal(table)
  }

  const activeTableOrder = activeTableModal
    ? safeOrders.find((o) => o.tableId === activeTableModal.id || o.table === activeTableModal.name)
    : null

  const weekday = new Date().toLocaleDateString('en-IN', { weekday: 'long' })

  return <>
    <PageHeading eyebrow={`${weekday} · Service`} title="The floor is yours." copy="A little bird’s-eye view of the evening." right={<span className="badge green"><span className="pulse-dot" />Live floor plan</span>} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 16 }}>{['All', 'Available', 'Reserved', 'Occupied', 'Needs bill'].map((status) => <button key={status} className={`menu-filter ${filter === status ? 'selected' : ''}`} onClick={() => setFilter(status)}>{status}{status === 'All' ? ` · ${safeTables.length}` : ` · ${safeTables.filter((t) => t?.status === status).length}`}</button>)}</div>
    <div className="waiter-overview">
      <section className="panel" style={{ padding: 18 }}>
        {zones.map((zone, index) => {
          const zoneTables = filtered.filter((table) => table?.zone === zone)
          if (!zoneTables.length && index >= defaultZones.length) return null
          return <div key={zone}>
            <div className="zone-head" style={{ marginTop: index ? 25 : 0 }}><span className="eyebrow">{zone}</span><span className="muted" style={{ fontSize: 9 }}>{index === 0 ? 'The heart of the house' : index === 1 ? 'Dine under the evening sky' : 'A little extra room'}</span></div>
            <div className="waiter-table-grid">{zoneTables.map((table) => {
              const request = pendingRequests.find((entry) => String(entry?.table?._id || entry?.table?.id || entry?.table) === String(table.id))
              return <TableCard key={table.id} table={table} pendingRequest={request} onRequestClick={() => onOpenRequest(request)} onClick={() => handleTableClick(table)} />
            })}</div>
          </div>
        })}
        {!filtered.length && <div className="muted" style={{ padding: 22, textAlign: 'center', fontSize: 11 }}>No tables in this section.</div>}
      </section>
      <aside className="panel" style={{ padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><div className="eyebrow">Arriving today</div><div className="serif" style={{ fontSize: 25 }}>Reservations</div></div><span className="badge gold">{safeReservations.reduce((count, entry) => count + (Number(entry?.party) || 0), 0)} guests</span></div>
        {safeReservations.length ? <div style={{ display: 'grid', gap: 12, marginTop: 13 }}>{safeReservations.map((entry) => <div key={entry.id || entry.code} className="panel-raised" style={{ padding: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><span className="avatar">{entry.initials || 'G'}</span><div style={{ flex: 1 }}><b style={{ fontSize: 11 }}>{entry.guest || entry.name || 'Guest'}</b><div className="muted" style={{ marginTop: 3, fontSize: 9 }}>{entry.party || 0} guests · {entry.table || '—'}</div></div><span style={{ color: 'var(--gold)', fontSize: 10, fontWeight: 600 }}>{entry.time || '—'}</span></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 11, paddingTop: 9, borderTop: '1px solid var(--line)' }}><span className={`badge ${entry.status === 'Completed' ? 'green' : entry.status === 'Cancelled' || entry.status === 'No Show' ? 'red' : 'gold'}`}>{entry.status || 'Confirmed'}</span><button className="btn btn-quiet" style={{ minHeight: 28, padding: '0 8px', fontSize: 9 }} onClick={() => setSelectedReservation(entry)}>Details</button></div>
        </div>)}</div> : <div className="muted" style={{ padding: '22px 4px', textAlign: 'center', fontSize: 10 }}>No reservations arriving today.</div>}
        <Link to="/waiter/order" className="btn btn-primary" style={{ width: '100%', marginTop: 17 }}>Start an order <ArrowRight size={14} /></Link>
      </aside>
    </div>
    <Modal open={!!seating} onClose={() => setSeating(null)} ariaLabel="Seat guests">
      {seating && <>
        <div className="eyebrow">{seating.status === 'Reserved' ? 'Reserved table' : 'Ready when you are'}</div>
        <h2 className="serif" style={{ margin: '3px 0', fontSize: 29 }}>Seat guests at {seating.name}</h2>
        <p className="muted" style={{ fontSize: 11 }}>This table comfortably seats {seating.seats}.</p>
        <label className="field-label">Party size<input className="field" type="number" min="1" max={seating.seats} value={guestCount} onChange={(e) => setGuestCount(Number(e.target.value))} /></label>
        <label className="field-label" style={{ marginTop: 12 }}>Reservation code <span className="muted">(optional)</span><input className="field" placeholder="RR-XXXXXX" value={reservationCode} onChange={(e) => setReservationCode(e.target.value)} /></label>
        <div className="modal-footer"><button className="btn btn-quiet" onClick={() => setSeating(null)}>Not yet</button><button className="btn btn-primary" onClick={confirmSeat}><Check size={14} /> Seat party</button></div>
      </>}
    </Modal>
    <Modal open={!!activeTableModal} onClose={() => setActiveTableModal(null)} ariaLabel="Occupied table actions">
      {activeTableModal && <>
        <div className="eyebrow">Table {activeTableModal.name} · {activeTableModal.zone}</div>
        <h2 className="serif" style={{ margin: '3px 0 10px', fontSize: 28 }}>Occupied · {activeTableModal.seats} seats</h2>
        {activeTableOrder ? <div className="panel-raised" style={{ padding: 14, marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 8 }}>
            <span className="muted">Active order · {activeTableOrder.items.length} item(s)</span>
            <b style={{ color: 'var(--gold)' }}>{formatINR(activeTableOrder.subtotal)}</b>
          </div>
          {activeTableOrder.items.slice(0, 4).map((item, idx) => <div key={item.id || idx} style={{ fontSize: 10, padding: '4px 0', borderTop: '1px solid var(--line)' }}>
            <b>{item.qty}×</b> {item.name}
          </div>)}
          {activeTableOrder.items.length > 4 && <div className="muted" style={{ fontSize: 9, marginTop: 4 }}>+{activeTableOrder.items.length - 4} more item(s)</div>}
        </div> : <p className="muted" style={{ fontSize: 11 }}>Guests are seated. No items have been sent to the kitchen yet.</p>}
        <div className="modal-footer">
          {!activeTableOrder && <button className="btn btn-quiet" disabled={releasingTable} style={{ color: '#e27e89' }} onClick={async () => {
            setReleasingTable(true)
            try {
              await onReleaseTable(activeTableModal.id)
              setActiveTableModal(null)
            } finally { setReleasingTable(false) }
          }}>{releasingTable ? 'Releasing…' : 'Release table'}</button>}
          <button className="btn btn-quiet" onClick={() => { const t = activeTableModal; setActiveTableModal(null); onOrderForTable(t, activeTableOrder?.orderId) }}><Plus size={14} /> {activeTableOrder ? 'Add items' : 'Take order'}</button>
          {activeTableOrder && <button className="btn btn-primary" onClick={() => { const t = activeTableModal; setActiveTableModal(null); onBill(t) }}><WalletCards size={14} /> Generate bill</button>}
        </div>
      </>}
    </Modal>
    <Modal open={!!selectedReservation} onClose={() => setSelectedReservation(null)} ariaLabel="Reservation details">
      {selectedReservation && <>
        <div className="eyebrow">Reservation {selectedReservation.code || selectedReservation.id}</div>
        <h2 className="serif" style={{ margin: '4px 0 8px', fontSize: 29 }}>{selectedReservation.guest || selectedReservation.name}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14, padding: '14px 0', borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)', fontSize: 11 }}>
          <div><div className="muted" style={{ fontSize: 9 }}>TIME</div><b>{selectedReservation.time || '—'}</b></div>
          <div><div className="muted" style={{ fontSize: 9 }}>PARTY SIZE</div><b>{selectedReservation.party || 0} guests</b></div>
          <div><div className="muted" style={{ fontSize: 9 }}>TABLE</div><b>{selectedReservation.table || '—'}</b></div>
          <div><div className="muted" style={{ fontSize: 9 }}>PHONE</div><b>{selectedReservation.phone || '—'}</b></div>
        </div>
        {selectedReservation.notes && <p className="muted" style={{ marginTop: 12, fontSize: 11 }}>Notes: {selectedReservation.notes}</p>}
        <div className="modal-footer">
          {selectedReservation.status === 'Confirmed' && <>
            <button className="btn btn-quiet" disabled={updatingReservation} onClick={async () => {
              setUpdatingReservation(true)
              try {
                await onUpdateReservationStatus(selectedReservation.id, 'no_show')
                setSelectedReservation(null)
              } finally { setUpdatingReservation(false) }
            }}>Mark no show</button>
            <button className="btn btn-primary" disabled={updatingReservation} onClick={async () => {
              setUpdatingReservation(true)
              try {
                await onUpdateReservationStatus(selectedReservation.id, 'completed')
                setSelectedReservation(null)
              } finally { setUpdatingReservation(false) }
            }}>Mark seated / completed</button>
          </>}
          {selectedReservation.status !== 'Confirmed' && <button className="btn btn-quiet" onClick={() => setSelectedReservation(null)}>Close</button>}
        </div>
      </>}
    </Modal>
  </>
}

function TableCard({ table, pendingRequest, onRequestClick, onClick }) {
  return <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onClick() } }} className="table-card panel-raised card-hover" style={{ minHeight: 105, padding: 13, borderColor: table.status === 'Available' ? 'rgba(31,122,99,.25)' : table.status === 'Needs bill' ? 'rgba(179,57,74,.4)' : 'var(--line)', color: 'var(--text)', textAlign: 'left' }}>
    <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 6 }}><b style={{ fontSize: 15 }}>{table.name}</b><span className={`badge ${tableColors[table.status] || 'gold'}`}>{table.status}</span></div>
    {pendingRequest && <button type="button" className="request-table-badge" onClick={(event) => { event.stopPropagation(); onRequestClick?.() }} aria-label={`Open customer request for ${table.name}`}><span className="request-pulse-dot" />Customer request</button>}
    <div className="muted" style={{ marginTop: 13, fontSize: 10 }}><Users size={11} style={{ display: 'inline', marginRight: 5 }} />{table.seats} seats</div>
    {table.status === 'Available' && <div style={{ marginTop: 6, color: '#59b597', fontSize: 9 }}>Ready for guests</div>}
    {table.status === 'Occupied' && <div style={{ marginTop: 6, color: 'var(--muted)', fontSize: 9 }}>Tap for order &amp; bill</div>}
  </div>
}

function OrderPlacement({ cart, addToCart, setQuantity, setItemNote, createOrder, menuItems, tables, categories: liveCategories = [], activeOrders = [] }) {
  const [searchParams] = useSearchParams()
  const existingOrderId = searchParams.get('orderId')
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [orderNotes, setOrderNotes] = useState('')
  const [table, setTable] = useState(searchParams.get('table') || '')
  const safeMenuItems = Array.isArray(menuItems) ? menuItems.filter(Boolean) : []
  const safeTables = Array.isArray(tables) ? tables.filter(Boolean) : []
  const safeCart = Array.isArray(cart) ? cart.filter(Boolean) : []

  useEffect(() => {
    const paramTable = searchParams.get('table')
    if (paramTable && safeTables.some((entry) => entry.name === paramTable)) {
      setTable(paramTable)
      return
    }
    if (!table || !safeTables.some((entry) => entry.name === table)) {
      if (safeTables[0]?.name) setTable(safeTables[0].name)
    }
  }, [safeTables, searchParams, table])

  const sectionTabs = useMemo(() => {
    const derived = liveCategories.length ? liveCategories : [...new Set(safeMenuItems.map((i) => i.category).filter(Boolean))]
    return ['All', ...derived]
  }, [liveCategories, safeMenuItems])

  const selectedTableObj = safeTables.find((entry) => entry.name === table)
  const matchingOpenOrder = existingOrderId
    || activeOrders.find((o) => (o.tableId === selectedTableObj?.id || o.table === table) && o.orderStatus === 'open')?.orderId

  const filtered = useMemo(() => safeMenuItems.filter((item) => item?.name && (category === 'All' || item.category === category) && item.name.toLowerCase().includes(query.toLowerCase())), [safeMenuItems, category, query])
  const total = safeCart.reduce((sum, item) => sum + (Number(item?.price) || 0) * (Number(item?.qty) || 0), 0)
  return <>
    <PageHeading eyebrow="Service · New ticket" title="A new order, coming up." copy="Build a thoughtful first course, or the whole evening." right={<Link to="/waiter" className="btn btn-quiet">Floor plan</Link>} />
    <div className="order-builder">
      <section className="panel" style={{ padding: 18 }}>
        <div className="order-browser-top"><div className="category-pills">{sectionTabs.map((entry) => <button key={entry} onClick={() => setCategory(entry)} className={`menu-filter ${category === entry ? 'selected' : ''}`}>{entry}</button>)}</div><div style={{ position: 'relative', width: 220 }}><Search size={14} style={{ position: 'absolute', top: 13, left: 12, color: 'var(--muted)' }} /><input className="field" placeholder="Search menu…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 35 }} /></div></div>
        <div className="order-menu-grid">{filtered.map((item) => <button key={item.id} onClick={() => addToCart(item)} className="panel-raised card-hover" style={{ overflow: 'hidden', padding: 0, color: 'var(--text)', textAlign: 'left' }}>
          <DishImage item={item} alt={item.name} width={400} style={{ width: '100%', aspectRatio: '4 / 3' }} />
          <div style={{ padding: 11 }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 7 }}><b style={{ fontSize: 10 }}>{item.name}</b><Plus size={13} color="var(--gold)" /></div><div className="muted" style={{ marginTop: 7, fontSize: 10 }}>{formatINR(item.price)} · {item.prep} min</div></div>
        </button>)}</div>
      </section>
      <aside className="panel order-cart" style={{ padding: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><div><div className="eyebrow">{matchingOpenOrder ? 'Adding to open order' : 'The ticket'}</div><div className="serif" style={{ fontSize: 25 }}>Build an order</div></div><span className="badge gold">{safeCart.reduce((sum, item) => sum + (Number(item?.qty) || 0), 0)} items</span></div>
        <label className="field-label" style={{ marginTop: 15 }}>Table<select className="field" value={table} onChange={(e) => setTable(e.target.value)}>{safeTables.map((entry) => <option key={entry.id} value={entry.name}>{entry.name} · {entry.status}</option>)}</select></label>
        <div style={{ minHeight: 180, maxHeight: 360, overflowY: 'auto', marginTop: 15 }}>{safeCart.map((item) => <div key={item.id} style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}><div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}><DishImage item={item} alt={item.name} width={100} className="dish-thumb-sm" /><b style={{ fontSize: 10 }}>{item.name || item.menuItem?.name || 'Menu item'}</b></div><span style={{ color: 'var(--gold)', fontSize: 10 }}>{formatINR((Number(item.price) || 0) * (Number(item.qty) || 0))}</span></div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}><input aria-label={`Special instructions for ${item.name}`} className="field" placeholder="Special instructions…" value={item.note || ''} onChange={(e) => setItemNote(item.id, e.target.value)} style={{ width: '64%', height: 31, fontSize: 9 }} /><div style={{ display: 'flex', alignItems: 'center', gap: 7 }}><button className="icon-btn" style={{ width: 25, height: 25 }} aria-label={`Remove one ${item.name}`} onClick={() => setQuantity(item.id, item.qty - 1)}><Minus size={12} /></button><span style={{ fontSize: 10 }}>{item.qty}</span><button className="icon-btn" style={{ width: 25, height: 25 }} aria-label={`Add one ${item.name}`} onClick={() => setQuantity(item.id, item.qty + 1)}><Plus size={12} /></button></div></div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 7 }}>{INSTRUCTION_PRESETS.map((instruction) => <button key={instruction} type="button" className="menu-filter" style={{ padding: '4px 7px', fontSize: 8 }} onClick={() => setItemNote(item.id, [item.note, instruction].filter(Boolean).join(', '))}>{instruction}</button>)}</div>
        </div>)}{!safeCart.length && <div className="muted" style={{ padding: '40px 10px', textAlign: 'center', fontSize: 11 }}>Select a dish to begin the order.</div>}</div>
        <label className="field-label" style={{ marginTop: 10 }}>Kitchen note <span className="muted">(optional)</span><input className="field" placeholder="Course timing or table note…" value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} style={{ height: 34, fontSize: 10 }} /></label>
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '13px 0', borderTop: '1px solid var(--line)', marginTop: 10, fontSize: 11 }}><span className="muted">Subtotal</span><b>{formatINR(total)}</b></div>
        <button className="btn btn-primary" disabled={!cart.length || !table} style={{ width: '100%' }} onClick={async (event) => {
          const button = event.currentTarget
          button.disabled = true
          try {
            const order = await createOrder(table, matchingOpenOrder, orderNotes.trim())
            if (order) {
              setOrderNotes('')
              toast.success(`${order.kotNumber ? `KOT #${order.kotNumber}` : order.id} sent to the kitchen`)
            }
          } catch (error) {
            toast.error(error.message || 'The order could not be sent to the kitchen.')
          } finally { button.disabled = false }
        }}>{matchingOpenOrder ? 'Add items to kitchen' : 'Send to kitchen'} <ArrowRight size={14} /></button>
      </aside>
    </div>
  </>
}

function ActiveOrders({ activeOrders = [] }) {
  const safeOrders = Array.isArray(activeOrders) ? activeOrders.filter(Boolean) : []
  return <>
    <PageHeading eyebrow="Kitchen & floor · Live" title="Orders in motion." copy="Keep an eye on every plate as it makes its way to the table." right={<span className="badge green"><span className="pulse-dot" />Live updates</span>} />
    <div className="orders-grid">{safeOrders.map((order) => <article key={order.orderId || order.id} className="panel" style={{ padding: 17 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}><div><div className="eyebrow">{order.orderStatus === 'billed' ? 'Billed' : 'Open'} · {order.time}</div><h3 className="serif" style={{ margin: '4px 0', fontSize: 25 }}>{order.table}</h3><div className="muted" style={{ fontSize: 10 }}>{order.guest} · {formatINR(order.subtotal)}</div></div><span className={`badge ${order.status === 'Ready' || order.status === 'Served' ? 'green' : order.status === 'Pending' ? 'amber' : 'gold'}`}>{order.status}</span></div>
      {order.notes && <div style={{ marginTop: 8, padding: '6px 9px', borderLeft: '2px solid var(--gold)', background: 'rgba(212,165,60,.08)', fontSize: 10 }}>Note: {order.notes}</div>}
      <div style={{ marginTop: 15, paddingTop: 10, borderTop: '1px solid var(--line)' }}>{(Array.isArray(order.items) ? order.items : []).map((item, index) => {
        const itemStatus = item?.kotStatus || order.status || 'Pending'
        const itemName = item?.name || item?.menuItem?.name || 'Menu item'
        return <div key={`${item?.id || itemName}${index}`} style={{ display: 'flex', alignItems: 'center', gap: 9, padding: '7px 0', fontSize: 10 }}><DishImage item={{ name: itemName, image: item?.menuItem?.image }} alt={itemName} width={96} style={{ width: 32, height: 32, borderRadius: 8, border: '1px solid var(--line)', flexShrink: 0 }} /><b style={{ color: 'var(--gold)' }}>{item?.qty || 0}×</b><div style={{ flex: 1 }}>{itemName}{item?.note && <div style={{ marginTop: 4, color: 'var(--gold)', fontSize: 9 }}>↳ {item.note}</div>}</div><span className={`badge ${itemStatus === 'Ready' || itemStatus === 'Served' ? 'green' : itemStatus === 'Pending' ? 'amber' : 'gold'}`}>{itemStatus}</span></div>
      })}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        {order.orderStatus !== 'billed' && <Link to={`/waiter/order?table=${encodeURIComponent(order.table)}&orderId=${encodeURIComponent(order.orderId || '')}`} className="btn" style={{ flex: 1, fontSize: 10 }}><Plus size={13} /> Add items</Link>}
        <Link to={`/waiter/billing?table=${encodeURIComponent(order.table)}`} className="btn btn-quiet" style={{ flex: order.orderStatus === 'billed' ? 1 : undefined, fontSize: 10 }}><WalletCards size={13} /> {order.orderStatus === 'billed' ? 'Complete payment' : 'Bill'}</Link>
      </div>
    </article>)}</div>
    {!safeOrders.length && <div className="panel" style={{ padding: 42, textAlign: 'center' }}><UtensilsCrossed color="var(--gold)" /><h2 className="serif" style={{ fontSize: 28 }}>All caught up.</h2><p className="muted" style={{ fontSize: 11 }}>There are no active orders at the moment.</p></div>}
  </>
}

const getSavedBillId = (orderId) => {
  if (!orderId) return ''
  try { return sessionStorage.getItem(`dineflow_bill_${orderId}`) || '' } catch { return '' }
}
const saveBillId = (orderId, billId) => {
  if (!orderId || !billId) return
  try { sessionStorage.setItem(`dineflow_bill_${orderId}`, billId) } catch { /* ignore */ }
}

function Billing({ tables, setTables, activeOrders, setActiveOrders, menuItems, refreshOrders }) {
  const [searchParams] = useSearchParams()
  const safeTables = Array.isArray(tables) ? tables.filter(Boolean) : []
  const safeOrders = Array.isArray(activeOrders) ? activeOrders.filter(Boolean) : []
  const safeMenuItems = Array.isArray(menuItems) ? menuItems.filter(Boolean) : []
  const defaultTable = searchParams.get('table')
    || safeTables.find((entry) => entry?.status === 'Needs bill')?.name
    || safeOrders[0]?.table
    || safeTables[0]?.name
    || ''
  const [table, setTable] = useState(defaultTable)
  const [serviceChargePct, setServiceChargePct] = useState('5')
  const [discountType, setDiscountType] = useState('flat')
  const [discountValue, setDiscountValue] = useState('0')
  const [method, setMethod] = useState('cash')
  const [upiRef, setUpiRef] = useState('')
  const [cardRef, setCardRef] = useState('')
  const [gatewayMode, setGatewayMode] = useState('demo')
  const [paymentRecord, setPaymentRecord] = useState(null)
  const [paid, setPaid] = useState(false)
  const [generatingBill, setGeneratingBill] = useState(false)
  const [paying, setPaying] = useState(false)
  const [bill, setBill] = useState(null)

  useEffect(() => {
    if (useMock) return undefined
    endpoints.bills.config().then(({ data }) => {
      if (data?.paymentGatewayMode) setGatewayMode(data.paymentGatewayMode)
    }).catch(() => {})
  }, [])

  useEffect(() => {
    const paramTable = searchParams.get('table')
    if (paramTable && safeTables.some((entry) => entry.name === paramTable)) {
      setTable(paramTable)
      return
    }
    if ((!table || !safeTables.some((entry) => entry.name === table)) && defaultTable) {
      setTable(defaultTable)
    }
  }, [safeTables, searchParams, table, defaultTable])

  const selectedOrder = safeOrders.find((order) => order?.table === table)
  const orderItems = Array.isArray(selectedOrder?.items) ? selectedOrder.items : []
  const subtotal = orderItems.reduce((sum, item) => {
    const name = item?.name || item?.menuItem?.name
    const price = item?.price ?? safeMenuItems.find((menuItem) => menuItem?.name === name)?.price ?? 0
    return sum + price * (Number(item?.qty) || 0)
  }, 0)
  const effectiveServicePct = Math.min(100, Math.max(0, Number(serviceChargePct) || 0))
  const amounts = calcBill({
    subtotal,
    serviceChargePct: effectiveServicePct,
    discount: { type: discountType, value: Math.max(0, Number(discountValue) || 0) }
  })

  useEffect(() => {
    if (useMock || !selectedOrder?.orderId || selectedOrder.orderStatus !== 'billed') return undefined
    const savedId = getSavedBillId(selectedOrder.orderId)
    if (!savedId) return undefined
    endpoints.bills.get(savedId).then((res) => {
      if (res.data) setBill(res.data)
    }).catch(() => {})
  }, [selectedOrder?.orderId, selectedOrder?.orderStatus])

  const generateBillOnly = async () => {
    if (!selectedOrder?.orderId && !useMock) return toast.error('There is no active order to bill at this table.')
    setGeneratingBill(true)
    try {
      if (!useMock) {
        const { data } = await endpoints.bills.create({
          orderId: selectedOrder.orderId,
          serviceChargePct: effectiveServicePct,
          discount: { type: discountType, value: Math.max(0, Number(discountValue) || 0) }
        })
        const createdBill = data?.bill
        const billId = createdBill?._id || createdBill?.id
        if (!billId) throw new Error('The billing service did not return a bill ID.')
        saveBillId(selectedOrder.orderId, billId)
        setBill(createdBill)
        setActiveOrders((current) => current.map((o) => o.orderId === selectedOrder.orderId ? { ...o, orderStatus: 'billed' } : o))
      } else {
        setBill({ ...amounts, id: `RR-${Date.now()}` })
      }
      setTables((current) => current.map((entry) => entry.name === table ? { ...entry, status: 'Needs bill' } : entry))
      toast.success(`Bill generated for ${table}`)
    } catch (error) {
      toast.error(error.message || 'Could not generate bill.')
    } finally {
      setGeneratingBill(false)
    }
  }

  const markPaid = async () => {
    if (!selectedOrder?.orderId && !useMock) return toast.error('There is no active order to bill at this table.')
    setPaying(true)
    try {
      if (!useMock) {
        let billId = bill?._id || bill?.id || getSavedBillId(selectedOrder.orderId)
        let createdBill = bill
        if (!billId) {
          const { data } = await endpoints.bills.create({
            orderId: selectedOrder.orderId,
            serviceChargePct: effectiveServicePct,
            discount: { type: discountType, value: Math.max(0, Number(discountValue) || 0) }
          })
          createdBill = data?.bill
          billId = createdBill?._id || createdBill?.id
          if (!billId) throw new Error('The billing service did not return a bill ID.')
          saveBillId(selectedOrder.orderId, billId)
        }
        const paymentPayload = {
          billId,
          method,
          ...(method === 'upi' ? { upiRef: upiRef.trim(), reference: upiRef.trim() } : {}),
          ...(method === 'card' && cardRef.trim() ? { reference: cardRef.trim() } : {})
        }
        const paymentRes = await endpoints.payments(paymentPayload)
        setPaymentRecord(paymentRes.data?.payment || paymentRes.data || null)
        setBill(createdBill)
        setActiveOrders((current) => current.filter((o) => o.orderId !== selectedOrder.orderId))
        refreshOrders()
      } else {
        setPaymentRecord({ method, paymentStatus: method === 'cash' ? 'recorded' : 'demo_confirmed' })
        setBill({ ...amounts, id: `RR-${Date.now()}` })
        setActiveOrders((current) => current.filter((o) => o.orderId !== selectedOrder?.orderId))
      }
      setPaid(true)
      setTables((current) => current.map((entry) => entry.name === table ? { ...entry, status: 'Available', currentOrder: null } : entry))
      toast.success(`${formatINR(bill?.grandTotal ?? amounts.grandTotal)} ${method === 'cash' ? 'cash payment recorded' : `${method.toUpperCase()} demo confirmation recorded`}`)
    } catch (error) {
      toast.error(error.message || 'The payment could not be completed.')
    } finally { setPaying(false) }
  }

  const displayAmounts = bill && bill.grandTotal !== undefined ? bill : amounts
  const rows = [
    ['Subtotal', displayAmounts.subtotal],
    [`Discount${discountType === 'percent' ? ` (${discountValue}%)` : ''}`, -(displayAmounts.discount?.amount || 0)],
    [`Service charge (${displayAmounts.serviceCharge?.pct ?? effectiveServicePct}%)`, displayAmounts.serviceCharge?.amount || 0],
    ['CGST (2.5%)', displayAmounts.cgst],
    ['SGST (2.5%)', displayAmounts.sgst],
    ['Round-off', displayAmounts.roundOff]
  ]
  return <>
    <PageHeading eyebrow="Payment · Table service" title={paid ? 'A lovely evening, settled.' : 'Let’s settle the bill.'} copy="A clear check and a graceful goodbye." right={<Link to="/waiter" className="btn btn-quiet">Floor plan</Link>} />
    <div className="billing-layout">
      <section className="panel" style={{ padding: 21 }}>
        <div className="eyebrow">Guest check</div><div className="serif" style={{ marginTop: 4, fontSize: 29 }}>{selectedOrder?.guest || 'Dining guests'}</div>
        <label className="field-label" style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 16 }}>Table<select className="field" value={table} onChange={(e) => { setTable(e.target.value); setPaid(false); setBill(null) }} style={{ width: 150 }}>{safeTables.map((entry) => <option key={entry.id} value={entry.name}>{entry.name}</option>)}</select><span className={`badge ${safeTables.find((entry) => entry.name === table)?.status === 'Needs bill' ? 'red' : 'amber'}`}>{safeTables.find((entry) => entry.name === table)?.status || 'Available'}</span></label>
        {orderItems.length ? <div style={{ marginTop: 19, paddingTop: 12, borderTop: '1px solid var(--line)' }}>{orderItems.map((item, index) => {
          const itemName = item?.name || item?.menuItem?.name || 'Menu item'
          const price = item?.price ?? safeMenuItems.find((menuItem) => menuItem?.name === itemName)?.price ?? 0
          return <div key={`${item?.id || itemName}${index}`} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 0', fontSize: 11 }}><span>{itemName} × {item?.qty || 0}</span><span>{formatINR(price * (Number(item?.qty) || 0))}</span></div>
        })}</div> : <div className="muted" style={{ padding: '32px 8px', textAlign: 'center', fontSize: 11 }}>No open order is attached to this table yet.</div>}
        <div style={{ display: 'grid', gap: 11, marginTop: 9, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
          {rows.map(([label, amount]) => <div key={label} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}><span className="muted">{label}</span><span>{formatINR(amount)}</span></div>)}
          {!paid && !bill && <>
            <label className="field-label" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, alignItems: 'center' }}>Service charge %<span className="muted" style={{ fontSize: 9 }}>0–25%</span><input aria-label="Service charge percentage" className="field" type="number" min="0" max="25" value={serviceChargePct} onChange={(event) => setServiceChargePct(event.target.value)} style={{ gridColumn: '1 / -1' }} /></label>
            <label className="field-label" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, alignItems: 'center' }}>Discount<select className="field" value={discountType} onChange={(event) => setDiscountType(event.target.value)}><option value="flat">Flat ₹</option><option value="percent">Percent %</option></select><input aria-label="Discount value" className="field" type="number" min="0" value={discountValue} onChange={(event) => setDiscountValue(event.target.value)} /></label>
          </>}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--line)' }}><b>Grand total</b><b style={{ color: 'var(--gold)', fontSize: 20 }}>{formatINR(displayAmounts.grandTotal)}</b></div>
      </section>
      <aside className="panel" style={{ padding: 21 }}>
        <div className="eyebrow">A smooth finish</div><div className="serif" style={{ marginTop: 4, fontSize: 26 }}>Choose payment</div><div className="payment-choices">{[['cash', 'Cash'], ['card', 'Card'], ['upi', 'UPI']].map(([value, label]) => <button key={value} onClick={() => setMethod(value)} className="panel-raised" style={{ display: 'grid', justifyItems: 'center', gap: 9, borderColor: method === value ? 'var(--gold)' : 'var(--line)', padding: 15, color: method === value ? 'var(--gold)' : 'var(--text)', background: method === value ? 'var(--gold-bg)' : 'var(--raised)' }}><WalletCards size={18} /><span style={{ fontSize: 10 }}>{label}</span></button>)}</div>
        {method !== 'cash' && gatewayMode !== 'live' && !paid && (
          <div className="panel" role="note" style={{ marginTop: 12, padding: '10px 12px', fontSize: 10, lineHeight: 1.55, borderColor: 'rgba(185,107,69,.38)', background: 'rgba(185,107,69,.08)' }}>
            <b>Demo / Test Payment Flow:</b> No live card or UPI gateway is configured. Confirming records a demo test confirmation — never enter real card numbers or CVVs.
          </div>
        )}
        {method === 'card' && !paid && (
          <label className="field-label" style={{ marginTop: 12 }}>
            Demo / POS terminal reference <span className="muted">(optional, never enter card number or CVV)</span>
            <input className="field" value={cardRef} onChange={(event) => setCardRef(event.target.value)} placeholder="e.g. POS-TEST-1042" maxLength={80} />
          </label>
        )}
        {method === 'upi' && !paid && (
          <label className="field-label" style={{ marginTop: 12 }}>
            UPI transaction reference <span className="muted">(required)</span>
            <input className="field" value={upiRef} onChange={(event) => setUpiRef(event.target.value)} placeholder="e.g. UPI-TEST-987654" maxLength={80} />
          </label>
        )}
        {paid ? <div role="status" className="panel-raised" style={{ marginTop: 20, padding: 15, textAlign: 'center' }}><span className="badge green">{method.toUpperCase()} · {paymentRecord?.paymentStatus === 'demo_confirmed' ? 'Demo Confirmed' : paymentRecord?.paymentStatus === 'verified' ? 'Gateway Verified' : 'Cash Recorded'}</span><div className="receipt" style={{ marginTop: 14, padding: 15, borderTop: '1px dashed var(--line)', textAlign: 'left' }}><div className="serif" style={{ textAlign: 'center', fontSize: 23 }}>Rasoi Royale</div><div className="muted" style={{ textAlign: 'center', fontSize: 9 }}>GSTIN: XXAAAAA0000A1Z0 · FSSAI: 00000000000000</div><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginTop: 10 }}><span>Table {table}</span><b>{formatINR(displayAmounts.grandTotal)}</b></div>{paymentRecord?.reference && <div className="muted" style={{ fontSize: 10, marginTop: 4 }}>Ref: {paymentRecord.reference}</div>}<p style={{ textAlign: 'center', fontSize: 10 }}>Thank you, Phir Aaiye 🙏</p></div><button className="btn" onClick={() => window.print()}>Print receipt</button></div> : <div style={{ display: 'grid', gap: 9, marginTop: 18 }}>
          {!bill && selectedOrder?.orderStatus !== 'billed' && <button disabled={generatingBill || paying || !orderItems.length} className="btn" style={{ width: '100%' }} onClick={generateBillOnly}>{generatingBill ? 'Generating bill…' : 'Generate bill (Needs bill)'}</button>}
          <button disabled={paying || generatingBill || !orderItems.length || (method === 'upi' && !upiRef.trim())} className="btn btn-primary" style={{ width: '100%' }} onClick={markPaid}><Check size={14} /> {paying ? 'Recording payment…' : method === 'cash' ? `Record Cash ${formatINR(displayAmounts.grandTotal)}` : `Confirm Demo ${method.toUpperCase()} ${formatINR(displayAmounts.grandTotal)}`}</button>
        </div>}
        <div className="muted" style={{ marginTop: 14, textAlign: 'center', fontSize: 9 }}>A digital receipt is always available for your guests.</div>
      </aside>
    </div>
  </>
}

export default function WaiterPage() {
  const path = useLocation().pathname.split('/')[2] || ''
  const navigate = useNavigate()
  const {
    tables: tableData, setTables, cart, addToCart, setQuantity, setItemNote, createOrder,
    activeOrders: orderData, setActiveOrders, liveReservations: reservationData, setLiveReservations,
    menuItems: menuData, categories = [], orderRequests: requestData = [],
    waiterLoading, waiterError, retryWaiterData, refreshOrders
  } = useApp()
  const tables = Array.isArray(tableData) ? tableData.filter(Boolean) : []
  const activeOrders = Array.isArray(orderData) ? orderData.filter(Boolean) : []
  const liveReservations = Array.isArray(reservationData) ? reservationData.filter(Boolean) : []
  const pendingRequests = (requestData ?? []).filter((entry) => entry?.status === 'pending')
  const menuItems = Array.isArray(menuData) ? menuData.filter(Boolean) : []
  const title = path === 'order' ? 'New order' : path === 'requests' ? 'Customer requests' : path === 'orders' ? 'Active orders' : path === 'billing' ? 'Billing' : path === 'reservations' ? 'Reservations' : 'Floor plan'

  const seat = async (id, guests, reservationCode) => {
    const table = tables.find((entry) => entry?.id === id)
    if (!table) throw new Error('Table not found.')
    if (!useMock) await endpoints.tables.seat(id, { guests, ...(reservationCode ? { reservationCode } : {}) })
    setTables((current) => current.map((entry) => entry.id === id ? { ...entry, status: 'Occupied' } : entry))
  }

  const releaseTable = async (id) => {
    try {
      if (!useMock) await endpoints.tables.setStatus(id, 'available')
      setTables((current) => current.map((entry) => entry.id === id ? { ...entry, status: 'Available', currentOrder: null } : entry))
      toast.success('Table marked available')
    } catch (error) {
      toast.error(error.message || 'Could not release table.')
    }
  }

  const updateReservationStatus = async (id, status) => {
    try {
      if (!useMock) await endpoints.reservations.updateStatus(id, status)
      const label = status.replaceAll('_', ' ').replace(/\b\w/g, (l) => l.toUpperCase())
      setLiveReservations((current) => current.map((entry) => entry.id === id ? { ...entry, status: label } : entry))
      toast.success(`Reservation updated to ${label}`)
    } catch (error) {
      toast.error(error.message || 'Could not update reservation status.')
    }
  }

  const openBill = (table) => navigate(`/waiter/billing?table=${encodeURIComponent(table.name)}`)
  const openOrderForTable = (table, orderId) => navigate(`/waiter/order?table=${encodeURIComponent(table.name)}${orderId ? `&orderId=${encodeURIComponent(orderId)}` : ''}`)

  return <DashboardLayout role="waiter" title={title} subtitle="Rasoi Royale · Dinner service">
    {path === 'requests' ? <CustomerRequests /> : waiterLoading ? <section className="panel" aria-busy="true" aria-label="Loading waiter dashboard" style={{ padding: 20 }}>
      <div className="skeleton-line short" /><div className="skeleton-line title" /><div className="skeleton-line" />
      <div className="skeleton-cards"><span /><span /><span /></div>
    </section> : waiterError ? <section className="panel" role="alert" style={{ padding: 32, textAlign: 'center' }}>
      <div className="eyebrow">Dashboard unavailable</div><h2 className="serif" style={{ fontSize: 27 }}>We couldn’t load the service data.</h2>
      <p className="muted">{waiterError}</p><button className="btn btn-primary" onClick={retryWaiterData}>Retry</button>
    </section> : path === 'order' ? <OrderPlacement cart={cart} addToCart={addToCart} setQuantity={setQuantity} setItemNote={setItemNote} createOrder={createOrder} menuItems={menuItems} tables={tables} categories={categories} activeOrders={activeOrders} /> :
      path === 'orders' ? <ActiveOrders activeOrders={activeOrders} /> :
      path === 'billing' ? <Billing tables={tables} setTables={setTables} activeOrders={activeOrders} setActiveOrders={setActiveOrders} menuItems={menuItems} refreshOrders={refreshOrders} /> :
      path === 'reservations' ? <><PageHeading eyebrow={`Today · ${liveReservations.length} bookings`} title="A warm welcome, every time." copy="Your guests are looking forward to an evening with us." /><section className="panel" style={{ padding: 18 }}><div className="reservation-list">{liveReservations.map((entry) => <div key={entry.id || entry.code} className="panel-raised" style={{ display: 'flex', alignItems: 'center', gap: 13, padding: 14 }}><span className="avatar">{entry.initials || String(entry.name || entry.guest || 'G').split(' ').map((word) => word[0]).join('')}</span><div style={{ flex: 1 }}><b style={{ fontSize: 12 }}>{entry.guest || entry.name || 'Guest'}</b><div className="muted" style={{ marginTop: 4, fontSize: 10 }}>{entry.party || 0} guests · {entry.phone || '—'}{entry.code ? ` · ${entry.code}` : ''}</div></div><b style={{ color: 'var(--gold)', fontSize: 11 }}>{entry.time || '—'}</b><span className={`badge ${entry.status === 'Completed' ? 'green' : entry.status === 'Cancelled' || entry.status === 'No Show' ? 'red' : 'gold'}`}>{entry.status || 'Confirmed'}</span></div>)}</div>{!liveReservations.length && <div className="muted" style={{ padding: 24, textAlign: 'center' }}>No reservations for today yet.</div>}</section></> :
      <FloorPlan tables={tables} reservations={liveReservations} activeOrders={activeOrders} pendingRequests={pendingRequests} onSeat={seat} onReleaseTable={releaseTable} onBill={openBill} onOrderForTable={openOrderForTable} onOpenRequest={(request) => navigate(`/waiter/requests?requestId=${encodeURIComponent(request?.id || '')}`)} onUpdateReservationStatus={updateReservationStatus} />}
  </DashboardLayout>
}
