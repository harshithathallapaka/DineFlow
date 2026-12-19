import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowDownUp, ArrowRight, Clock3, Leaf, Minus, Moon, Plus, Search, ShoppingBag, Sparkles, Sun, User, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { Brand, PublicHeader } from '../components/Layout'
import { useApp } from '../context/AppContext'
import { categories as fallbackCategories } from '../data/mockData'
import { formatINR } from '../utils/formatINR'
import { useDebounce } from '../hooks/useDebounce'
import { endpoints, useMock } from '../api'
import Modal from '../components/ui/Modal'
import DishImage from '../components/ui/DishImage'
import { useSocket } from '../hooks/useSocket'
import { getCategoryImage, getDishImageByName } from '../utils/menuImages'

const readSavedTableId = () => {
  try {
    return sessionStorage.getItem('dineflow_table_id') || ''
  } catch (error) {
    console.warn('Unable to read the saved table choice:', error)
    return ''
  }
}

const readSavedRequest = () => {
  try {
    const raw = sessionStorage.getItem('dineflow_customer_request')
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function MenuCard({ item, cartQty = 0, onOpen, onAdd, onSetQty }) {
  const dietLabel = item.foodType === 'jain' ? 'Jain' : item.foodType === 'egg' ? 'Egg' : item.veg ? 'Veg' : 'Non-veg'
  const dietStyle = item.foodType === 'egg'
    ? { borderColor: 'rgba(255,255,255,.2)', color: '#f8d482', background: 'rgba(45,30,6,.82)' }
    : item.veg
      ? { borderColor: 'rgba(255,255,255,.2)', color: '#b8eddc', background: 'rgba(9,24,19,.78)' }
      : { borderColor: 'rgba(255,255,255,.2)', color: '#f7b4b0', background: 'rgba(54,14,14,.84)' }
  return <motion.article layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="panel card-hover food-card">
    <button onClick={() => onOpen(item)} aria-label={`View ${item.name}`} style={{ display: 'block', width: '100%', border: 0, padding: 0, background: 'transparent', textAlign: 'left' }}>
      <div className="food-card-img">
        <DishImage item={item} alt={item.name} width={760} style={{ width: '100%', height: '100%' }} />
        <span className={`badge ${item.veg ? 'green' : item.foodType === 'egg' ? 'amber' : 'red'}`} style={{ position: 'absolute', top: 12, left: 12, ...dietStyle }}>{dietLabel}</span>
        {item.isBestseller && <span className="badge gold" style={{ position: 'absolute', top: 12, right: 12, borderColor: 'rgba(212,165,60,.4)', color: '#f0d488', background: 'rgba(7,20,18,.84)' }}>Bestseller</span>}
      </div>
    </button>
    <div style={{ padding: 15 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
        <div><h3 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>{item.name}</h3><div className="muted" style={{ marginTop: 6, fontSize: 10, lineHeight: 1.6 }}>{item.description}</div></div>
        <span style={{ color: 'var(--gold)', fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{formatINR(item.price)}</span>
      </div>
      {item.tags?.length > 0 && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 9 }}>{item.tags.map((tag) => <span key={tag} className="badge gold" style={{ padding: '4px 7px', fontSize: 8 }}>{tag}</span>)}</div>}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 15, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
        <span className="muted" style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 10 }}><Clock3 size={12} /> {item.prep} min <span aria-label={`Spice level ${item.spice || 0}`} title={`Spice level ${item.spice || 0}`} style={{ color: '#e8831a', marginLeft: 5 }}>{'🌶'.repeat(item.spice || 0)}</span></span>
        {cartQty > 0 ? <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <button aria-label={`Remove one ${item.name}`} className="icon-btn" style={{ width: 28, height: 28 }} onClick={() => onSetQty(item.id, cartQty - 1)}><Minus size={13} /></button>
          <b style={{ fontSize: 11, minWidth: 14, textAlign: 'center', color: 'var(--gold)' }}>{cartQty}</b>
          <button aria-label={`Add one ${item.name}`} className="icon-btn" style={{ width: 28, height: 28, color: 'var(--gold)' }} onClick={() => onSetQty(item.id, cartQty + 1)}><Plus size={13} /></button>
        </div> : <button aria-label={`Add ${item.name} to order`} className="icon-btn" style={{ width: 30, height: 30, color: 'var(--gold)' }} onClick={() => onAdd(item)}><Plus size={16} /></button>}
      </div>
    </div>
  </motion.article>
}

export default function CustomerPage({ menuMode = false }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const table = searchParams.get('table')
  const [category, setCategory] = useState('All dishes')
  const [query, setQuery] = useState('')
  const debouncedQuery = useDebounce(query)
  const [vegOnly, setVegOnly] = useState(false)
  const [sort, setSort] = useState('popular')
  const [selected, setSelected] = useState(null)
  const [showCart, setShowCart] = useState(false)
  const [tableInfo, setTableInfo] = useState(null)
  const [selectedTableId, setSelectedTableId] = useState(() => table || readSavedTableId())
  const [publicTables, setPublicTables] = useState([])
  const [tableListLoading, setTableListLoading] = useState(false)
  const [tableListError, setTableListError] = useState('')
  const [tableListReload, setTableListReload] = useState(0)
  const [serverRequest, setServerRequest] = useState(readSavedRequest)
  const [sendingRequest, setSendingRequest] = useState(false)
  const [orderNotes, setOrderNotes] = useState('')
  const {
    user, cart, addToCart, setQuantity, setItemNote, clearCart, setOrderRequests,
    tables: mockTables = [], theme, toggleTheme, menuItems, menuLoading,
    categories: liveCategories = [], language, toggleLanguage
  } = useApp()
  useEffect(() => {
    try {
      if (serverRequest) sessionStorage.setItem('dineflow_customer_request', JSON.stringify(serverRequest))
      else sessionStorage.removeItem('dineflow_customer_request')
    } catch { /* ignore */ }
  }, [serverRequest])
  const hindi = language === 'hi'
  const categoryOptions = useMemo(() => {
    const names = liveCategories.length ? liveCategories : fallbackCategories
    return ['All dishes', ...names]
  }, [liveCategories])
  const activeTableId = table || selectedTableId
  const selectedTable = (publicTables ?? []).find((entry) => String(entry?._id || entry?.id) === String(activeTableId))
  const activeTableNumber = tableInfo?.number || selectedTable?.number || (activeTableId ? String(activeTableId) : '')

  const onOrderRequestUpdated = useCallback((request) => {
    if (!request || (request.id || request._id) !== serverRequest?.id) return
    setServerRequest((current) => ({ ...current, ...request, id: request.id || request._id }))
  }, [serverRequest?.id])

  useSocket({
    allowGuest: Boolean(!useMock && (table || (serverRequest?.id && serverRequest?.customerToken))),
    requestId: serverRequest?.id,
    requestToken: serverRequest?.customerToken,
    onOrderRequest: onOrderRequestUpdated
  })

  useEffect(() => {
    if (!useMock || !serverRequest?.id) return undefined
    const syncStatus = (requests) => {
      if (!Array.isArray(requests)) return
      const current = requests.find((entry) => entry?.id === serverRequest.id)
      if (current) setServerRequest(current)
    }
    const onChanged = (event) => syncStatus(event.detail)
    const onStorage = (event) => {
      if (event.key !== 'dineflow_order_requests') return
      try {
        syncStatus(JSON.parse(event.newValue || '[]'))
      } catch (error) {
        console.error('Unable to read updated demo customer request:', error)
      }
    }
    window.addEventListener('dineflow-order-requests-changed', onChanged)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('dineflow-order-requests-changed', onChanged)
      window.removeEventListener('storage', onStorage)
    }
  }, [serverRequest?.id])

  useEffect(() => {
    if (!table) {
      setSelectedTableId(readSavedTableId())
      setTableInfo(null)
      return
    }
    setSelectedTableId(table)
    try {
      sessionStorage.setItem('dineflow_table_id', table)
    } catch (error) {
      console.warn('Unable to remember the QR table choice:', error)
    }
  }, [table])

  useEffect(() => {
    if (table) {
      setTableListLoading(false)
      setTableListError('')
      return undefined
    }
    if (useMock) {
      const options = (mockTables ?? []).filter(Boolean).map((entry) => ({
        _id: entry?._id || entry?.id,
        number: entry?.number || entry?.name,
        name: entry?.name || entry?.number,
        zone: entry?.zone
      }))
      setPublicTables(options)
      setTableListLoading(false)
      setTableListError('')
      if (selectedTableId && !options.some((entry) => String(entry._id) === String(selectedTableId))) {
        setSelectedTableId('')
        try { sessionStorage.removeItem('dineflow_table_id') } catch (error) { console.warn('Unable to clear the saved table choice:', error) }
      }
      return undefined
    }
    let active = true
    setTableListLoading(true)
    setTableListError('')
    endpoints.tables.publicList().then(({ data }) => {
      if (!active) return
      const options = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : []
      setPublicTables(options ?? [])
      setSelectedTableId((current) => {
        if (current && !options.some((entry) => String(entry?._id || entry?.id) === String(current))) {
          try { sessionStorage.removeItem('dineflow_table_id') } catch (error) { console.warn('Unable to clear the saved table choice:', error) }
          return ''
        }
        return current
      })
    }).catch((error) => {
      if (active) {
        console.error('Unable to load public tables:', error)
        setTableListError(error.message || 'Could not load tables.')
      }
    }).finally(() => {
      if (active) setTableListLoading(false)
    })
    return () => { active = false }
  }, [table, mockTables, tableListReload, selectedTableId])

  useEffect(() => {
    if (!table || useMock) return undefined
    let active = true
    endpoints.tables.public(table).then(({ data }) => {
      if (active) setTableInfo(data)
    }).catch((error) => {
      if (active) toast.error(error.message || 'Could not verify this table QR code.')
    })
    return () => { active = false }
  }, [table])

  const filtered = useMemo(() => (menuItems || [])
    .filter((item) => category === 'All dishes' || item.category === category)
    .filter((item) => !vegOnly || item.veg)
    .filter((item) => `${item.name} ${item.description}`.toLowerCase().includes(debouncedQuery.toLowerCase()))
    .sort((a, b) => sort === 'price-low' ? a.price - b.price : sort === 'price-high' ? b.price - a.price : b.popular - a.popular), [menuItems, category, vegOnly, debouncedQuery, sort])

  const addItem = (item) => { addToCart(item); toast.success(`${item.name} added to your order`) }
  const cartQtyMap = useMemo(() => new Map((cart || []).map((entry) => [entry.id, entry.qty])), [cart])
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0)
  const cartTotal = cart.reduce((sum, item) => sum + item.price * item.qty, 0)
  const estimatedGst = Math.round(cartTotal * 0.05)
  const estimatedGrandTotal = cartTotal + estimatedGst
  const chooseTable = (tableId) => {
    setSelectedTableId(tableId)
    try {
      if (tableId) sessionStorage.setItem('dineflow_table_id', tableId)
      else sessionStorage.removeItem('dineflow_table_id')
    } catch (error) {
      console.warn('Unable to remember the selected table:', error)
    }
  }

  const submitCustomerRequest = async () => {
    if (!activeTableId || !cart.length || sendingRequest) return
    setSendingRequest(true)
    try {
      let request
      if (useMock) {
        request = {
          id: `demo-request-${Date.now()}`,
          table: { number: activeTableNumber, name: selectedTable?.name || tableInfo?.name || activeTableNumber },
          items: cart.map((item) => ({ menuItem: item.id, name: item.name, price: item.price, qty: item.qty, instructions: item.note || '' })),
          notes: orderNotes.trim(),
          subtotal: cartTotal,
          status: 'pending',
          createdAt: new Date().toISOString()
        }
        let requests = []
        try {
          requests = JSON.parse(localStorage.getItem('dineflow_order_requests') || '[]')
          if (!Array.isArray(requests)) requests = []
        } catch (error) {
          console.error('Unable to read saved demo customer requests:', error)
        }
        requests = [request, ...requests.filter((entry) => entry?.id !== request.id)]
        localStorage.setItem('dineflow_order_requests', JSON.stringify(requests))
        window.dispatchEvent(new CustomEvent('dineflow-order-requests-changed', { detail: requests }))
      } else {
        const tableId = String(tableInfo?._id || selectedTable?._id || activeTableId || '').trim()
        if (!/^[a-f\d]{24}$/i.test(tableId)) {
          throw new Error('Choose a valid table before requesting your server.')
        }
        const items = (cart ?? []).map((item) => {
          const menuItem = String(item?._id || item?.id || '').trim()
          const qty = Number(item?.qty)
          if (!/^[a-f\d]{24}$/i.test(menuItem)) {
            throw new Error('A selected menu item has an invalid ID. Refresh the menu and try again.')
          }
          if (!Number.isInteger(qty) || qty < 1) {
            throw new Error('A selected item has an invalid quantity.')
          }
          const instructions = typeof item?.note === 'string' ? item.note.trim() : ''
          return { menuItem, qty, ...(instructions ? { instructions } : {}) }
        })
        const trimmedNotes = orderNotes.trim()
        const { data } = await endpoints.orderRequests.create({ tableId, items, ...(trimmedNotes ? { notes: trimmedNotes } : {}) })
        request = data?.data ?? data
      }
      if (!request?.id && !request?._id) throw new Error('The server did not return a customer request ID.')
      const normalized = { ...request, id: request.id || request._id }
      setServerRequest(normalized)
      setOrderRequests((current) => [normalized, ...(current ?? []).filter((entry) => entry?.id !== normalized.id)])
      clearCart()
      setOrderNotes('')
      setShowCart(false)
      toast.success('Your server has been notified.')
    } catch (error) {
      const fieldError = error.response?.data?.errors?.[0]?.msg
      toast.error(fieldError || error.response?.data?.message || error.message || 'Could not notify your server. Please try again.')
    } finally {
      setSendingRequest(false)
    }
  }

  if (menuMode) return <div className="app-shell">
    <header className="topbar" style={{ position: 'sticky', justifyContent: 'space-between', padding: '0 max(18px, 5vw)' }}>
      <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ color: 'var(--gold)' }}>✳</span><span className="serif" style={{ fontSize: 21 }}>Rasoi <i style={{ color: 'var(--gold)', fontWeight: 400 }}>Royale</i></span></Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span className="muted" style={{ fontSize: 10 }}>Daily · 12:00–23:30</span>
        {user?.role ? (
          <Link to={`/${user.role}`} className="btn btn-quiet" style={{ minHeight: 34, padding: '0 10px', fontSize: 10 }}><User size={13} /> My Account</Link>
        ) : (
          <Link to="/login" className="btn btn-quiet" style={{ minHeight: 34, padding: '0 10px', fontSize: 10 }}>Sign in</Link>
        )}
        <button className="btn btn-quiet" style={{ minHeight: 34, padding: '0 10px', fontSize: 10 }} onClick={toggleLanguage}>{hindi ? 'EN' : 'हिंदी'}</button>
        <button aria-label="Toggle theme" onClick={toggleTheme} className="icon-btn">{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button>
        <button aria-label="View order" onClick={() => setShowCart(true)} className="icon-btn" style={{ position: 'relative' }}><ShoppingBag size={16} />{cart.length > 0 && <span style={{ position: 'absolute', top: -5, right: -5, display: 'grid', width: 16, height: 16, placeItems: 'center', borderRadius: '50%', color: '#FAF7F0', background: 'var(--gold)', fontSize: 9 }}>{cart.reduce((sum, item) => sum + item.qty, 0)}</span>}</button>
      </div>
    </header>
    <main style={{ maxWidth: 1120, margin: 'auto', padding: '34px 22px 70px' }}>
      {activeTableId && <div className="panel" style={{ display: 'flex', alignItems: 'center', gap: 11, marginBottom: 26, padding: '12px 15px', borderColor: 'rgba(201,162,77,.27)', background: 'linear-gradient(100deg,rgba(201,162,77,.1),transparent)' }}>
        <span className="pulse-dot" /><div style={{ fontSize: 11 }}>You’re dining with us at <b style={{ color: 'var(--gold)' }}>Table {activeTableNumber}</b></div><span className="muted" style={{ marginLeft: 'auto', fontSize: 10 }}>Your server is just a tap away</span>
      </div>}
      {serverRequest && <div className="panel customer-request-status" role="status" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className={`badge ${serverRequest.status === 'accepted' ? 'green' : serverRequest.status === 'rejected' ? 'red' : 'gold'}`}>{serverRequest.status === 'accepted' ? 'Accepted' : serverRequest.status === 'rejected' ? 'Rejected' : 'Waiting'}</span>
          <span>{serverRequest.status === 'accepted' ? 'Your order is accepted and being prepared in our kitchen.' : serverRequest.status === 'rejected' ? (serverRequest.rejectionReason || 'Your server could not accept this request.') : 'Your server has been notified and will confirm shortly.'}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 10 }}>
          {serverRequest.items?.length > 0 && <span className="muted">{serverRequest.items.reduce((s, i) => s + (i.qty || 0), 0)} item(s) · {formatINR(serverRequest.subtotal)}</span>}
          {serverRequest.status !== 'pending' && <button type="button" className="btn btn-quiet" style={{ minHeight: 28, padding: '0 10px', fontSize: 10 }} onClick={() => setServerRequest(null)}>Dismiss</button>}
        </div>
      </div>}
      <div style={{ marginBottom: 27 }}><div className="eyebrow">Rasoi Royale · स्वाद से स्वागतम्</div><h1 className="serif" style={{ margin: '5px 0', fontSize: 48, fontWeight: 500 }}>{hindi ? 'हमारा खास ' : 'A royal taste of '}<i style={{ color: 'var(--gold)' }}>{hindi ? 'मेन्यू' : 'India.'}</i></h1><p className="muted" style={{ maxWidth: 530, fontSize: 12, lineHeight: 1.8 }}>Authentic North &amp; South Indian flavours, crafted with tradition. Thoughtfully prepared and served with warmth.</p></div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 9, marginBottom: 17 }}>
        <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 340 }}><Search size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} /><input className="field" placeholder="Find something delicious…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ paddingLeft: 38 }} /></div>
        <button className={`menu-filter ${vegOnly ? 'selected' : ''}`} onClick={() => setVegOnly(!vegOnly)}><Leaf size={13} /> Veg only</button>
        <label className="menu-filter" style={{ cursor: 'pointer' }}><ArrowDownUp size={13} /><select aria-label="Sort menu" value={sort} onChange={(e) => setSort(e.target.value)} style={{ border: 0, outline: 0, color: 'inherit', background: 'transparent', fontSize: 11 }}><option value="popular">Most loved</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label>
      </div>
      <div style={{ display: 'flex', gap: 8, overflowX: 'auto', margin: '0 -4px 21px', padding: '4px' }}>
        {categoryOptions.map((name) => <button key={name} onClick={() => setCategory(name)} className={`menu-filter ${category === name ? 'selected' : ''}`} style={{ flexShrink: 0, padding: name === 'All dishes' ? '8px 14px' : '5px 12px 5px 6px' }}>
          {name !== 'All dishes' && <DishImage src={getCategoryImage(name)} alt="" className="cat-pill-img" />}
          <span>{name}</span>
        </button>)}
      </div>
      {menuLoading ? <div className="panel" aria-busy="true" style={{ padding: 38, textAlign: 'center' }}><span className="muted" style={{ fontSize: 11 }}>Preparing the menu…</span></div> : filtered.length ? <motion.div layout className="menu-grid">{filtered.map((item) => <MenuCard key={item.id} item={item} cartQty={cartQtyMap.get(item.id) || 0} onOpen={setSelected} onAdd={addItem} onSetQty={setQuantity} />)}</motion.div> : <div className="panel" style={{ padding: 44, textAlign: 'center' }}><Sparkles color="var(--gold)" /><h3 className="serif" style={{ fontSize: 24 }}>No dishes found. Try a different flavour.</h3></div>}
      <div className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20, marginTop: 42, padding: 20 }}>
        <div><div className="eyebrow">Need a recommendation?</div><div className="serif" style={{ marginTop: 4, fontSize: 23 }}>Our team would love to help.</div></div>
        <Link to="/reserve" className="btn btn-quiet">Reserve a table <ArrowRight size={14} /></Link>
      </div>
    </main>
    {cartCount > 0 && !showCart && <div style={{ position: 'fixed', left: '50%', bottom: 18, zIndex: 40, transform: 'translateX(-50%)', width: 'min(480px, calc(100vw - 28px))' }}>
      <button onClick={() => setShowCart(true)} className="btn btn-primary" style={{ width: '100%', minHeight: 50, justifyContent: 'space-between', padding: '0 18px', boxShadow: '0 14px 36px rgba(0,0,0,.45)' }}>
        <span><ShoppingBag size={15} style={{ display: 'inline', marginRight: 8, verticalAlign: '-2px' }} />{cartCount} {cartCount === 1 ? 'item' : 'items'} in order</span>
        <span>Review &amp; Send · {formatINR(cartTotal)}</span>
      </button>
    </div>}
    <Modal open={!!selected} onClose={() => setSelected(null)} ariaLabel={selected?.name} className="modal--flush">
      {selected && <>
        <div style={{ height: 250, overflow: 'hidden', background: 'var(--raised)' }}><DishImage item={selected} alt={selected.name} width={1000} loading="eager" style={{ width: '100%', height: '100%' }} /></div><div style={{ padding: 22 }}>
          <div className="eyebrow">{selected.category} · {selected.prep} min · {selected.station?.replace('_', ' ')}</div><div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10, marginTop: 5 }}><h2 className="serif" style={{ margin: 0, fontSize: 31, fontWeight: 500 }}>{selected.name}</h2><button className="icon-btn" aria-label="Close details" onClick={() => setSelected(null)}><X size={15} /></button></div>
          <p className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>{selected.description}. Prepared to order with ingredients selected at their peak.</p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 22 }}><b style={{ color: 'var(--gold)', fontVariantNumeric: 'tabular-nums' }}>{formatINR(selected.price)}</b><button className="btn btn-primary" onClick={() => { addItem(selected); setSelected(null) }}><Plus size={14} /> Add to order</button></div>
        </div>
      </>}
    </Modal>
    <Modal open={showCart} onClose={() => setShowCart(false)} ariaLabel="Your order" className="modal--flush">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: 20, borderBottom: '1px solid var(--line)' }}><div><div className="eyebrow">Your selection</div><h2 className="serif" style={{ margin: '3px 0 0', fontSize: 27 }}>A table for good taste</h2></div><button className="icon-btn" aria-label="Close order" onClick={() => setShowCart(false)}><X size={15} /></button></div>
      {activeTableId && <div className="cart-table-label"><span className="badge gold">Table {activeTableNumber}</span></div>}
      <div style={{ maxHeight: '45vh', overflowY: 'auto', padding: 18 }}>{cart.length ? cart.map((item) => <div key={item.id} style={{ padding: '12px 0', borderBottom: '1px solid var(--line)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 11, minWidth: 0 }}>
            <DishImage item={item} alt={item.name} width={120} className="dish-thumb-md" />
            <div style={{ minWidth: 0 }}><b style={{ fontSize: 12 }}>{item.name}</b><div className="muted" style={{ marginTop: 4, fontSize: 10 }}>{formatINR(item.price)} each</div></div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><button className="icon-btn" style={{ width: 28, height: 28 }} aria-label={`Remove one ${item.name}`} onClick={() => setQuantity(item.id, item.qty - 1)}><Minus size={13} /></button><span>{item.qty}</span><button className="icon-btn" style={{ width: 28, height: 28 }} aria-label={`Add one ${item.name}`} onClick={() => setQuantity(item.id, item.qty + 1)}><Plus size={13} /></button></div>
        </div>
        <input className="field" placeholder="Special instruction (e.g. less spicy)…" value={item.note || ''} onChange={(e) => setItemNote(item.id, e.target.value)} style={{ marginTop: 8, height: 32, fontSize: 10 }} />
      </div>) : <div className="muted" style={{ padding: 28, textAlign: 'center', fontSize: 12 }}>Your order is waiting for its first delicious thing.</div>}</div>
      {cart.length > 0 && <div style={{ padding: '0 20px 10px' }}><input className="field" placeholder="Notes for your server (optional)…" value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} style={{ height: 36, fontSize: 11 }} /></div>}
      <div style={{ padding: '14px 20px', borderTop: '1px solid var(--line)', display: 'grid', gap: 6, fontSize: 11 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Subtotal</span><span>{formatINR(cartTotal)}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Estimated GST (5%)</span><span>{formatINR(estimatedGst)}</span></div>
        <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px dashed var(--line)', fontSize: 13 }}><b>Estimated total</b><b style={{ color: 'var(--gold)' }}>{formatINR(estimatedGrandTotal)}</b></div>
        {cart.length > 0 && <button type="button" onClick={() => { clearCart(); setOrderNotes(''); toast('Order cleared') }} className="muted" style={{ justifySelf: 'start', marginTop: 4, border: 0, padding: 0, background: 'transparent', fontSize: 10, textDecoration: 'underline' }}>Clear bag</button>}
      </div>
      <div className="cart-request-controls">
        {!table && <div className="cart-table-picker">
          <label className="field-label" htmlFor="customer-table-select">Select your table</label>
          <select id="customer-table-select" className="field" value={selectedTableId} onChange={(event) => chooseTable(event.target.value)} disabled={tableListLoading || Boolean(tableListError)}>
            <option value="">{tableListLoading ? 'Loading tables…' : 'Choose a table'}</option>
            {(publicTables ?? []).map((entry) => <option key={entry?._id || entry?.id} value={entry?._id || entry?.id}>{entry?.number || entry?.name}{entry?.zone ? ` · ${entry.zone}` : ''}</option>)}
          </select>
          {tableListError && <div role="alert" className="table-list-error">{tableListError}<button type="button" className="btn btn-quiet" onClick={() => setTableListReload((current) => current + 1)}>Retry</button></div>}
        </div>}
        {user?.role === 'customer' ? (
          <div style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 10, border: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
            <span>Ordering as <b>{user.name || user.email}</b></span>
            <Link to="/customer/orders" style={{ color: 'var(--gold)', fontWeight: 600 }}>Track orders →</Link>
          </div>
        ) : (
          <div style={{ marginBottom: 10, padding: '8px 12px', borderRadius: 10, border: '1px dashed var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10 }}>
            <span className="muted">Want to save order history &amp; track kitchen status?</span>
            <Link to="/login" style={{ color: 'var(--gold)', fontWeight: 600 }}>Sign in</Link>
          </div>
        )}
        <span className="request-submit-tooltip" title={!activeTableId ? 'Choose your table first' : undefined}>
          <button className="btn request-submit-button" disabled={!cart.length || !activeTableId || sendingRequest || serverRequest?.status === 'pending'} style={{ width: '100%' }} onClick={submitCustomerRequest}>{sendingRequest ? 'Notifying your server…' : serverRequest?.status === 'pending' ? 'Request sent · Waiting' : 'Request your server'} <ArrowRight size={14} /></button>
        </span>
      </div>
    </Modal>
  </div>

  const featured = menuItems.filter((item) => item.popular > 90).slice(0, 6)
  return <div className="app-shell">
    <section className="hero"><PublicHeader overlay />
      <div className="hero-content"><div className="eyebrow" style={{ color: '#E8DCC5' }}>स्वागतम् · A celebration of India</div>
        <h1 className="hero-title">{hindi ? <>शाही दावत,<br /><em>शाही अंदाज़ में।</em></> : <>A Royal Feast,<br /><em>Served Smart.</em></>}</h1>
        <p className="hero-copy">{hindi ? 'परंपरा के साथ तैयार, उत्तर और दक्षिण भारत के प्रामाणिक स्वाद।' : 'Authentic North & South Indian flavours, crafted with tradition.'}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 11, marginTop: 27 }}><Link to="/menu" className="btn btn-primary">{hindi ? 'मेन्यू देखें' : 'Explore Menu'} <ArrowRight size={14} /></Link><Link to="/reserve" className="btn" style={{ borderColor: 'rgba(232,220,197,.42)', color: '#FAF7F0', background: 'rgba(23,63,53,.45)' }}>{hindi ? 'टेबल आरक्षित करें' : 'Reserve Your Table'}</Link></div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 9, marginTop: 35, color: 'rgba(250,247,240,.82)', fontSize: 10 }}><span className="pulse-dot" /> Open daily <span style={{ color: 'rgba(232,220,197,.45)' }}>·</span> 12:00 PM — 11:30 PM</div>
      </div>
      <div style={{ position: 'absolute', right: '7%', bottom: 42, color: 'rgba(232,220,197,.65)', fontSize: 9, letterSpacing: '.17em', writingMode: 'vertical-rl' }}>SCROLL TO DISCOVER　↓</div>
    </section>
    <section id="story" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 50, alignItems: 'center', maxWidth: 1140, margin: 'auto', padding: '100px 25px' }}>
      <div style={{ position: 'relative', height: 390, borderRadius: 18, overflow: 'hidden' }}><DishImage src={getDishImageByName('Butter Chicken')} alt="Butter Chicken at Rasoi Royale" style={{ width: '100%', height: '100%' }} /><div style={{ position: 'absolute', right: 16, bottom: 16, border: '1px solid rgba(232,220,197,.28)', borderRadius: 12, padding: 14, color: '#FAF7F0', background: 'rgba(23,63,53,.88)', backdropFilter: 'blur(10px)' }}><div className="eyebrow" style={{ color: '#E8DCC5' }}>Rasoi Royale</div><div className="serif" style={{ fontSize: 22, color: '#FAF7F0' }}>Tradition, served royally.</div></div></div>
      <div><div className="eyebrow">A royal Indian dining experience</div><h2 className="serif" style={{ margin: '12px 0 14px', fontSize: 49, lineHeight: .95, fontWeight: 500 }}>Rooted in tradition.<br /><i style={{ color: 'var(--gold)' }}>Made for today.</i></h2><p className="muted" style={{ maxWidth: 440, fontSize: 12, lineHeight: 1.9 }}>From tandoor-fired favourites to slow-simmered regional curries, every dish honours the flavours and craft of India's kitchens.</p><p className="muted" style={{ maxWidth: 440, fontSize: 12, lineHeight: 1.9 }}>Gather around, take your time, and let our team make you feel at home.</p><Link to="/reserve" className="btn btn-quiet" style={{ marginTop: 10, color: 'var(--gold)' }}>Reserve your place <ArrowRight size={14} /></Link></div>
    </section>
    <section id="menu" style={{ padding: '72px 22px 82px', background: 'var(--surface)' }}>
      <div style={{ maxWidth: 1140, margin: 'auto' }}><div style={{ display: 'flex', alignItems: 'end', justifyContent: 'space-between', gap: 20, marginBottom: 24 }}><div><div className="eyebrow">Chef's signatures</div><h2 className="serif" style={{ margin: '5px 0 0', fontSize: 42, fontWeight: 500 }}>A taste of Rasoi Royale.</h2></div><Link to="/menu" className="btn btn-quiet">View full menu <ArrowRight size={14} /></Link></div>
        {menuLoading ? <div className="panel" style={{ padding: 34, textAlign: 'center' }}><span className="muted" style={{ fontSize: 11 }}>Loading signatures…</span></div> : <div className="menu-grid">{featured.map((item) => <MenuCard key={item.id} item={item} cartQty={cartQtyMap.get(item.id) || 0} onOpen={() => navigate('/menu')} onAdd={(dish) => { addItem(dish); navigate('/menu') }} onSetQty={setQuantity} />)}</div>}
      </div>
    </section>
    <section id="visit" style={{ maxWidth: 1140, margin: 'auto', padding: '82px 22px 70px' }}>
      <div className="panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 25, padding: '30px 34px' }}>
        <div><div className="eyebrow">Find your way</div><h3 className="serif" style={{ margin: '6px 0', fontSize: 27 }}>Come by, stay awhile.</h3><div className="muted" style={{ fontSize: 11, lineHeight: 1.8 }}>Rasoi Royale · DineFlow<br />India<br />Daily · 12:00 PM – 11:30 PM</div></div>
        <div><div className="eyebrow">Hours at the table</div><div style={{ marginTop: 12, fontSize: 11, lineHeight: 2 }}>Lunch <span className="muted">12:00 PM – 3:30 PM</span><br />Dinner <span className="muted">7:00 PM – 11:30 PM</span><br />Open daily<br />Walk-ins welcome</div></div>
        <div><div className="eyebrow">Make an evening of it</div><p className="muted" style={{ fontSize: 11, lineHeight: 1.8 }}>For dinner reservations and special gatherings, our team is happy to help create the right kind of evening.</p><div style={{ display: 'flex', flexWrap: 'wrap', gap: 9 }}><Link to="/reserve" className="btn btn-primary">Find a table</Link><Link to="/reservation/manage" className="btn btn-quiet">Manage booking</Link></div></div>
      </div>
    </section>
    <footer style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, borderTop: '1px solid var(--line)', padding: '22px 6.5%', color: 'var(--muted)', fontSize: 10 }}><Brand /><span>© 2026 Rasoi Royale. Phir aaiye 🙏</span><div style={{ display: 'flex', gap: 16 }}><Link to="/register">Guest sign up</Link><Link to="/login">Sign in</Link></div></footer>
  </div>
}
