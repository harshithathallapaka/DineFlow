import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bell, Check, Clock3, X } from 'lucide-react'
import toast from 'react-hot-toast'
import Modal from '../components/ui/Modal'
import DishImage from '../components/ui/DishImage'
import { PageHeading } from '../components/Layout'
import { useApp } from '../context/AppContext'
import { endpoints, useMock } from '../api'
import { formatINR } from '../utils/formatINR'

const timeSince = (date, now) => {
  const requestedAt = new Date(date).getTime()
  if (!Number.isFinite(requestedAt)) return 'Just now'
  const minutes = Math.max(0, Math.floor((now - requestedAt) / 60000))
  if (minutes < 1) return 'Just now'
  if (minutes === 1) return '1 min ago'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  return `${hours} hr${hours === 1 ? '' : 's'} ago`
}

export default function CustomerRequests() {
  const {
    orderRequests = [], setOrderRequests, orderRequestsLoading, orderRequestsError, retryOrderRequests,
    setOrders, setTables
  } = useApp()
  const [searchParams] = useSearchParams()
  const selectedRequestId = searchParams.get('requestId')
  const [now, setNow] = useState(Date.now())
  const [rejecting, setRejecting] = useState(null)
  const [reason, setReason] = useState('')
  const [actionId, setActionId] = useState('')
  const safeRequests = useMemo(() => (orderRequests ?? []).filter((request) => request?.status === 'pending'), [orderRequests])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!selectedRequestId) return
    document.getElementById(`customer-request-${selectedRequestId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [selectedRequestId, safeRequests.length])

  const acceptRequest = async (request) => {
    setActionId(request.id)
    try {
      if (!useMock) {
        await endpoints.orderRequests.accept(request.id)
        setOrderRequests((current) => (current ?? []).filter((entry) => entry?.id !== request.id))
      } else {
        const tableName = request.table?.number || request.table?.name || 'T01'
        const ticket = {
          id: `K-${Date.now()}`,
          orderId: `O-${Date.now()}`,
          table: tableName,
          time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
          status: 'Pending',
          items: (request.items ?? []).map((item) => ({ name: item?.name, qty: item?.qty, note: item?.instructions || '' }))
        }
        setOrderRequests((current) => (current ?? []).map((entry) => entry?.id === request.id ? { ...entry, status: 'accepted' } : entry))
        setOrders((current) => [ticket, ...(current ?? [])])
        setTables((current) => (current ?? []).map((table) => table?.name === tableName ? { ...table, status: 'Occupied' } : table))
      }
      toast.success(`${request.table?.number || request.table?.name || 'Table'} request accepted`)
    } catch (error) {
      toast.error(error.message || 'Could not accept this customer request.')
    } finally {
      setActionId('')
    }
  }

  const rejectRequest = async () => {
    if (!rejecting) return
    setActionId(rejecting.id)
    try {
      if (!useMock) {
        await endpoints.orderRequests.reject(rejecting.id, reason.trim())
        setOrderRequests((current) => (current ?? []).filter((entry) => entry?.id !== rejecting.id))
      } else {
        const updated = (orderRequests ?? []).map((entry) => entry?.id === rejecting.id
          ? { ...entry, status: 'rejected', rejectionReason: reason.trim() }
          : entry)
        setOrderRequests(updated)
      }
      setRejecting(null)
      setReason('')
      toast.success('Customer request rejected')
    } catch (error) {
      toast.error(error.message || 'Could not reject this customer request.')
    } finally {
      setActionId('')
    }
  }

  return <>
    <PageHeading eyebrow="Table service · Live" title="Customer requests." copy="Fresh orders, sent directly from your guests’ menu." right={<span className="badge gold"><Bell size={12} />{safeRequests.length} pending</span>} />
    {orderRequestsLoading ? <section className="request-grid" aria-busy="true" aria-label="Loading customer requests">{[0, 1, 2].map((item) => <div key={item} className="panel request-skeleton"><div className="skeleton-line short" /><div className="skeleton-line title" /><div className="skeleton-line" /><div className="skeleton-line" /></div>)}</section> :
      orderRequestsError ? <section className="panel" role="alert" style={{ padding: 32, textAlign: 'center' }}>
        <div className="eyebrow">Requests unavailable</div><h2 className="serif" style={{ fontSize: 27 }}>We couldn’t load customer requests.</h2>
        <p className="muted">{orderRequestsError}</p><button className="btn btn-primary" onClick={retryOrderRequests}>Retry</button>
      </section> :
        safeRequests.length ? <section className="request-grid">{safeRequests.map((request) => {
          const tableName = request?.table?.name || request?.table?.number || 'Table'
          const tableNumber = request?.table?.number || request?.table?.name || '—'
          const items = (request?.items ?? []).filter(Boolean)
          return <article id={`customer-request-${request.id}`} key={request.id} className={`panel request-card ${selectedRequestId === request.id ? 'request-card-selected' : ''}`}>
            <header className="request-card-head">
              <div><div className="eyebrow">New request · {timeSince(request.createdAt, now)}</div><h2 className="serif" style={{ margin: '4px 0 0', fontSize: 27 }}>{tableName}</h2></div>
              <span className="badge gold">Table {tableNumber}</span>
            </header>
            <div className="request-items">{items.map((item, index) => {
              const itemName = item?.name || item?.menuItem?.name || 'Menu item'
              return <div key={item?._id || `${item?.menuItem}-${index}`} className="request-item">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <DishImage item={{ name: itemName, image: item?.menuItem?.image }} alt={itemName} width={96} className="dish-thumb-sm" />
                  <div><b style={{ color: 'var(--gold)' }}>{item?.qty || 0}×</b><span style={{ marginLeft: 9 }}>{itemName}</span>
                    {item?.instructions && <div className="muted request-instructions">Note · {item.instructions}</div>}</div>
                </div>
                <span>{formatINR((Number(item?.price) || 0) * (Number(item?.qty) || 0))}</span>
              </div>
            })}</div>
            <footer className="request-card-footer">
              <div className="request-subtotal"><span className="muted">Subtotal</span><b>{formatINR(Number(request?.subtotal) || 0)}</b></div>
              <div className="request-actions">
                <button className="btn btn-primary" disabled={actionId === request.id} onClick={() => acceptRequest(request)}><Check size={14} />{actionId === request.id ? 'Working…' : 'Accept'}</button>
                <button className="btn btn-quiet" disabled={Boolean(actionId)} onClick={() => { setRejecting(request); setReason('') }}><X size={14} />Reject</button>
              </div>
            </footer>
          </article>
        })}</section> : <section className="panel request-empty">
          <span className="request-empty-icon"><Clock3 size={20} /></span><h2 className="serif" style={{ margin: 0, fontSize: 29 }}>No customer requests yet</h2>
          <p className="muted" style={{ margin: 0, fontSize: 11 }}>New requests from the menu will appear here automatically.</p>
        </section>}
    <Modal open={Boolean(rejecting)} onClose={() => { setRejecting(null); setReason('') }} ariaLabel="Reject customer request" className="modal--square">
      {rejecting && <>
        <div className="eyebrow">Customer request</div><h2 className="serif" style={{ margin: '4px 0 8px', fontSize: 29 }}>Decline this request?</h2>
        <p className="muted" style={{ fontSize: 11 }}>A reason is optional. The guest will see the request status.</p>
        <label className="field-label">Reason (optional)<textarea className="field request-reason" maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Add a short explanation…" /></label>
        <div className="modal-footer"><button className="btn btn-quiet" onClick={() => { setRejecting(null); setReason('') }}>Cancel</button><button className="btn btn-primary" disabled={Boolean(actionId)} onClick={rejectRequest}>Reject request</button></div>
      </>}
    </Modal>
  </>
}
