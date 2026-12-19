import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Check, Clock3, LogOut, Maximize2, Moon, Sun, UtensilsCrossed } from 'lucide-react'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { endpoints, useMock } from '../api'
import { useCountdown } from '../hooks/useCountdown'
import DishImage from '../components/ui/DishImage'

const stages = ['Pending', 'Preparing', 'Ready', 'Served']
const nextStage = { Pending: 'Preparing', Preparing: 'Ready', Ready: 'Served' }
const stageTone = { Pending: 'amber', Preparing: 'gold', Ready: 'green', Served: 'green' }
const stationLabel = { tandoor: 'Tandoor', curry: 'Curry', biryani_rice: 'Biryani / Rice', chaat: 'Chaat', dessert: 'Dessert', beverage: 'Beverage', bread: 'Bread' }

const elapsedMinutes = (order, now) => {
  if (order.createdAtMs) {
    const end = order.status === 'Served' && order.servedAtMs ? order.servedAtMs : now
    return Math.max(0, (end - order.createdAtMs) / 60000)
  }
  const [minutes, seconds] = String(order.elapsed || '00:00').split(':').map(Number)
  return (minutes || 0) + (seconds || 0) / 60
}

function KitchenOrder({ order, onAdvance, now, busy }) {
  const elapsed = elapsedMinutes(order, now)
  const delayed = order.status !== 'Served' && elapsed > 25
  const warning = order.status !== 'Served' && elapsed > 15
  const next = nextStage[order.status]
  const ticketLabel = order.kotNumber ? `KOT #${order.kotNumber}` : order.id
  return <motion.article layout initial={{ opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, scale: .96 }} className="kitchen-card" style={{ borderColor: delayed ? 'rgba(179,57,74,.65)' : warning ? 'rgba(224,160,48,.5)' : 'var(--line)', boxShadow: delayed ? '0 0 25px rgba(179,57,74,.08)' : 'none' }}>
    <div style={{ display: 'flex', alignItems: 'start', justifyContent: 'space-between', gap: 10 }}>
      <div><div className="eyebrow">{ticketLabel} · {order.time}</div><h3 className="serif" style={{ margin: '3px 0', fontSize: 28 }}>{order.table}</h3><div className="muted" style={{ fontSize: 10 }}>{order.guest}</div></div>
      <div style={{ textAlign: 'right' }}><span className={`badge ${delayed ? 'red' : warning ? 'amber' : stageTone[order.status]}`}>{order.status}</span><div style={{ display: 'flex', alignItems: 'center', justifyContent: 'end', gap: 5, marginTop: 8, color: delayed ? '#e27e89' : warning ? '#edb652' : 'var(--muted)', fontSize: 11, fontVariantNumeric: 'tabular-nums' }}><Clock3 size={12} />{`${String(Math.floor(elapsed)).padStart(2, '0')}:${String(Math.floor((elapsed % 1) * 60)).padStart(2, '0')}`}</div></div>
    </div>
    {order.notes && <div style={{ marginTop: 10, borderLeft: '3px solid var(--terracotta)', padding: '6px 9px', background: 'var(--gold-bg)', color: 'var(--text)', fontSize: 10 }}>ORDER NOTE · {order.notes}</div>}
    <div style={{ marginTop: 12, borderTop: '1px solid var(--line)', paddingTop: 7 }}>
      {order.items.map((item, index) => <div key={`${item.id || item.name}${index}`} style={{ display: 'grid', gridTemplateColumns: '36px 29px 1fr', alignItems: 'start', gap: 8, padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
        <DishImage item={{ name: item.name, image: item.menuItem?.image }} alt={item.name} width={96} style={{ width: 36, height: 36, borderRadius: 8, border: '1px solid var(--line)' }} />
        <b style={{ display: 'grid', width: 25, height: 25, placeItems: 'center', borderRadius: 7, color: 'var(--gold)', background: 'var(--gold-bg)', fontSize: 11 }}>{item.qty}×</b>
        <div><div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, fontSize: 12, fontWeight: 600 }}>{item.name}{item.station && <span className="badge gold">{stationLabel[item.station] || item.station}</span>}</div>{item.note && <div style={{ marginTop: 6, borderLeft: '3px solid var(--terracotta)', padding: '5px 8px', color: 'var(--text)', background: 'var(--gold-bg)', fontSize: 10 }}>NOTE · {item.note}</div>}</div>
      </div>)}
    </div>
    {next ? <button disabled={busy} className={`btn ${order.status === 'Ready' ? 'btn-primary' : ''}`} onClick={() => onAdvance(order.id, next)} style={{ width: '100%', minHeight: 43, marginTop: 13, fontSize: 11 }}>{busy ? 'Updating…' : order.status === 'Pending' ? 'Start preparing' : order.status === 'Preparing' ? 'Mark ready' : 'Mark served'} <Check size={14} /></button> : <div style={{ marginTop: 13, color: '#59b597', fontSize: 10, textAlign: 'center' }}>Service complete · thank you, team</div>}
  </motion.article>
}

export default function KitchenPage() {
  const navigate = useNavigate()
  const { orders, setOrders, theme, toggleTheme, liveConnected, logout, kitchenLoading, kitchenError, retryKitchenData } = useApp()
  const now = useCountdown()
  const [filter, setFilter] = useState('All tickets')
  const [stationFilter, setStationFilter] = useState('All stations')
  const [busyId, setBusyId] = useState('')
  const [flash, setFlash] = useState(false)
  useEffect(() => {
    const handler = () => { setFlash(true); window.setTimeout(() => setFlash(false), 1200) }
    window.addEventListener('dineflow-new-order', handler)
    return () => window.removeEventListener('dineflow-new-order', handler)
  }, [])
  const visibleOrders = useMemo(() => (orders || []).filter((order) => {
    if (filter !== 'All tickets' && order.status !== filter) return false
    if (stationFilter !== 'All stations') {
      const hasStation = (order.items || []).some((item) => item.station === stationFilter)
      if (!hasStation) return false
    }
    return true
  }), [orders, filter, stationFilter])
  const advance = async (id, status) => {
    if (busyId) return
    setBusyId(id)
    try {
      if (!useMock) await endpoints.kots.updateStatus(id, status.toLowerCase())
      setOrders((current) => current.map((order) => order.id === id
        ? { ...order, status, ...(status === 'Served' ? { servedAtMs: Date.now() } : {}) }
        : order))
      toast.success(`Ticket moved to ${status.toLowerCase()}`)
    } catch (error) {
      toast.error(error.message || 'The kitchen ticket could not be updated.')
    } finally {
      setBusyId('')
    }
  }
  const toggleFullScreen = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen()
      else await document.exitFullscreen()
    } catch { toast.error('Full-screen mode is not available in this browser.') }
  }
  return <div className="kds-shell">
    <header className="kds-topbar">
      <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}><span style={{ display: 'grid', width: 34, height: 34, placeItems: 'center', borderRadius: 10, color: '#E8DCC5', background: 'linear-gradient(135deg,#173F35,#245A4C)', border: '1px solid rgba(185,107,69,.45)' }}><UtensilsCrossed size={16} /></span><div><div className="serif" style={{ fontSize: 23, lineHeight: 1 }}>Rasoi Royale <span style={{ color: 'var(--gold)' }}>·</span> Kitchen</div><div className="muted" style={{ marginTop: 4, fontSize: 9 }}>Live kitchen display · Service</div></div></div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}><span className={`badge ${liveConnected ? 'green' : useMock ? 'gold' : 'red'}`}><span className="pulse-dot" />{liveConnected ? 'Live' : useMock ? 'Demo mode' : 'Offline'}</span><button aria-label="Toggle theme" className="icon-btn" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}</button><button className="icon-btn" aria-label="Toggle fullscreen" onClick={toggleFullScreen}><Maximize2 size={15} /></button><button className="icon-btn" aria-label="Sign out of kitchen display" onClick={() => { logout(); navigate('/login') }}><LogOut size={15} /></button></div>
    </header>
    <main className="kds-content">
      <div className={`kds-welcome ${flash ? 'new-order-flash' : ''}`} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 15, marginBottom: 19, padding: '16px 18px', border: '1px solid var(--line)', borderRadius: 15, background: flash ? 'var(--gold-bg)' : 'linear-gradient(100deg,var(--gold-bg),transparent)' }}>
        <div><div className="eyebrow">On the pass</div><div className="serif" style={{ marginTop: 1, fontSize: 27 }}>Every plate has a story.</div></div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}><div className="muted" style={{ fontSize: 10 }}>Live tickets <b style={{ color: 'var(--text)' }}>{orders.filter((order) => order.status !== 'Served').length}</b></div><select className="field" aria-label="Filter by station" value={stationFilter} onChange={(e) => setStationFilter(e.target.value)} style={{ width: 145, height: 36, fontSize: 10 }}><option>All stations</option>{Object.entries(stationLabel).map(([val, lbl]) => <option key={val} value={val}>{lbl}</option>)}</select><select className="field" aria-label="Filter kitchen tickets" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 145, height: 36, fontSize: 10 }}><option>All tickets</option>{stages.map((stage) => <option key={stage}>{stage}</option>)}</select></div>
      </div>
      {kitchenLoading ? <div className="panel" aria-busy="true" style={{ padding: 38, textAlign: 'center' }}><span className="muted" style={{ fontSize: 11 }}>Loading kitchen tickets…</span></div> :
        kitchenError ? <div className="panel" role="alert" style={{ padding: 32, textAlign: 'center' }}>
          <div className="eyebrow">Kitchen display unavailable</div><h2 className="serif" style={{ fontSize: 26 }}>Could not load tickets.</h2>
          <p className="muted">{kitchenError}</p><button className="btn btn-primary" onClick={retryKitchenData}>Retry</button>
        </div> :
        <div className="kds-board">{stages.map((stage) => {
          const tickets = visibleOrders.filter((order) => order.status === stage)
          const accent = { Pending: '#9C6913', Preparing: '#B96B45', Ready: '#173F35', Served: '#2F6F5E' }[stage]
          return <section key={stage} className="board-column" style={{ borderTop: `2px solid ${accent}` }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13 }}><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 7, height: 7, borderRadius: '50%', background: accent }} /><h2 style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase' }}>{stage}</h2></div><span className="badge" style={{ color: accent }}>{tickets.length}</span></div>
            <div className="kds-cards"><AnimatePresence mode="sync">{tickets.map((order) => <KitchenOrder key={order.id} order={order} now={now} busy={busyId === order.id} onAdvance={advance} />)}</AnimatePresence></div>
            {!tickets.length && <div className="kds-empty"><span style={{ fontSize: 21, opacity: .35 }}>✳</span><span>Nothing on the pass</span></div>}
          </section>
        })}</div>}
    </main>
    <footer style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 23px', color: 'var(--muted)', fontSize: 9 }}><span>RASOI ROYALE · KITCHEN DISPLAY</span><span>Good work happens one plate at a time.</span></footer>
  </div>
}
