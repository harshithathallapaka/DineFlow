import { useCallback, useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import toast from 'react-hot-toast'
import { DashboardLayout, PageHeading } from '../components/Layout'
import Modal from '../components/ui/Modal'
import { endpoints } from '../api'
import { useSocket } from '../hooks/useSocket'
import { useApp } from '../context/AppContext'

const pageSize = 20
const statuses = ['All', 'confirmed', 'cancelled', 'completed', 'no_show']
const statusLabel = (value = '') => value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
const dateLabel = (value) => value ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const reservationId = (reservation) => reservation._id || reservation.id

export default function AdminReservations() {
  const { user } = useApp()
  const [reservations, setReservations] = useState([])
  const [date, setDate] = useState('')
  const [status, setStatus] = useState('All')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState({ page: 1, limit: pageSize, total: 0, pages: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [cancelTarget, setCancelTarget] = useState(null)
  const [saving, setSaving] = useState(false)

  const loadReservations = useCallback(async () => {
    setLoading(true)
    setError('')
    const params = { page, limit: pageSize }
    if (date) params.date = date
    if (status !== 'All') params.status = status
    if (search.trim()) params.search = search.trim()
    try {
      const response = await endpoints.reservations.list(params)
      const rows = response.data.data
      const pageInfo = response.data.pagination
      if (!Array.isArray(rows) || !pageInfo) throw new Error('The server returned an invalid reservations response.')
      setReservations(rows)
      setPagination(pageInfo)
    } catch (requestError) {
      console.error('Unable to load admin reservations:', requestError)
      setError(requestError.message || 'Could not load reservations.')
    } finally {
      setLoading(false)
    }
  }, [date, page, search, status])

  useEffect(() => { loadReservations() }, [loadReservations])

  const matchesCurrentFilters = useCallback((reservation) => {
    if (date && new Date(reservation.date).toISOString().slice(0, 10) !== date) return false
    if (status !== 'All' && reservation.status !== status) return false
    const value = search.trim().toLowerCase()
    return !value || [reservation.code, reservation.name, reservation.phone]
      .some((field) => String(field || '').toLowerCase().includes(value))
  }, [date, search, status])

  const updateFromSocket = useCallback((reservation, isNew = false) => {
    const id = reservationId(reservation)
    const matches = matchesCurrentFilters(reservation)
    setReservations((current) => {
      const exists = current.some((item) => reservationId(item) === id)
      if (!matches) return current.filter((item) => reservationId(item) !== id)
      if (exists) return current.map((item) => reservationId(item) === id ? reservation : item)
      if (!isNew || page !== 1) return current
      return [reservation, ...current].sort((a, b) => new Date(b.date) - new Date(a.date) || a.slot.localeCompare(b.slot)).slice(0, pageSize)
    })
    if (isNew && matches) {
      setPagination((current) => ({ ...current, total: current.total + 1, pages: Math.ceil((current.total + 1) / pageSize) }))
      toast.success(`New reservation: ${reservation.code}`)
    }
  }, [matchesCurrentFilters, page])

  const onReservation = useCallback((reservation) => updateFromSocket(reservation, true), [updateFromSocket])
  const onReservationCancelled = useCallback((reservation) => updateFromSocket(reservation), [updateFromSocket])
  const onReservationStatus = useCallback((reservation) => updateFromSocket(reservation), [updateFromSocket])
  useSocket({ authenticated: Boolean(user), onReservation, onReservationCancelled, onReservationStatus })

  const saveStatus = async (reservation, nextStatus) => {
    setSaving(true)
    try {
      const { data } = await endpoints.reservations.updateStatus(reservationId(reservation), nextStatus)
      const updated = data.reservation || data
      setReservations((current) => current.map((item) => reservationId(item) === reservationId(updated) ? updated : item)
        .filter(matchesCurrentFilters))
      setCancelTarget(null)
      toast.success(`Reservation ${updated.code} marked ${statusLabel(nextStatus).toLowerCase()}.`)
    } catch (requestError) {
      console.error('Unable to update reservation status:', requestError)
    } finally {
      setSaving(false)
    }
  }

  const updateFilter = (setter) => (event) => {
    setter(event.target.value)
    setPage(1)
  }

  return <DashboardLayout role="admin" title="Reservations" subtitle="Rasoi Royale · DineFlow">
    <div className="admin-module">
      <PageHeading eyebrow="Guest bookings" title="Reservations" copy="Every reservation, across all dates." />
      <section className="panel" style={{ padding: 18 }}>
        <div className="module-toolbar">
          <div style={{ position: 'relative', flex: '1 1 200px', maxWidth: 340 }}>
            <Search size={14} style={{ position: 'absolute', top: 13, left: 12, color: 'var(--muted)' }} />
            <input className="field" placeholder="Search code, guest, or phone…" value={search} onChange={updateFilter(setSearch)} style={{ paddingLeft: 36 }} />
          </div>
          <input className="field date-field" aria-label="Filter by date" type="date" value={date} onChange={updateFilter(setDate)} />
          <select className="field" aria-label="Filter reservation status" value={status} onChange={updateFilter(setStatus)}>
            {statuses.map((value) => <option key={value} value={value}>{statusLabel(value)}</option>)}
          </select>
        </div>
        {loading ? <div aria-label="Loading reservations" style={{ display: 'grid', gap: 9, padding: '15px 0' }}>
          {Array.from({ length: 5 }, (_, index) => <div key={index} className="panel-raised" style={{ height: 45, opacity: .65 }} />)}
        </div> : error ? <div role="alert" className="panel-raised" style={{ marginTop: 16, padding: 24, textAlign: 'center' }}>
          <p style={{ color: '#e27e89' }}>{error}</p>
          <button className="btn btn-primary" onClick={loadReservations}>Retry</button>
        </div> : <>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr>{['Code', 'Guest name', 'Phone', 'Date', 'Slot', 'Party size', 'Table', 'Status', 'Actions'].map((heading) => <th key={heading}>{heading}</th>)}</tr></thead>
              <tbody>
                {reservations.map((reservation) => <tr key={reservationId(reservation)}>
                  <td style={{ color: 'var(--gold)', fontWeight: 600 }}>{reservation.code}</td>
                  <td>{reservation.name}</td>
                  <td>{reservation.phone}</td>
                  <td>{dateLabel(reservation.date)}</td>
                  <td>{reservation.slot}</td>
                  <td>{reservation.partySize}</td>
                  <td>{reservation.table?.number || reservation.table?.name || '—'}{reservation.table?.zone ? <span className="muted"> · {reservation.table.zone}</span> : ''}</td>
                  <td><span className={`badge ${reservation.status === 'completed' ? 'green' : reservation.status === 'cancelled' || reservation.status === 'no_show' ? 'red' : 'gold'}`}>{statusLabel(reservation.status)}</span></td>
                  <td><div style={{ display: 'flex', gap: 5 }}>
                    {reservation.status === 'confirmed' && <>
                      <button className="btn btn-quiet" style={{ minHeight: 30, fontSize: 10 }} onClick={() => saveStatus(reservation, 'completed')} disabled={saving}>Complete</button>
                      <button className="btn btn-quiet" style={{ minHeight: 30, fontSize: 10 }} onClick={() => saveStatus(reservation, 'no_show')} disabled={saving}>No show</button>
                      <button className="btn btn-quiet" style={{ minHeight: 30, fontSize: 10, color: '#e27e89' }} onClick={() => setCancelTarget(reservation)} disabled={saving}>Cancel</button>
                    </>}
                  </div></td>
                </tr>)}
                {!reservations.length && <tr><td colSpan={9} style={{ padding: 36, textAlign: 'center', color: 'var(--muted)' }}>
                  <div className="serif" style={{ color: 'var(--text)', fontSize: 22 }}>No reservations yet</div>
                  <div style={{ marginTop: 5 }}>Bookings will appear here as soon as guests reserve a table.</div>
                </td></tr>}
              </tbody>
            </table>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 14 }}>
            <span className="muted" style={{ fontSize: 10 }}>{pagination.total} reservations · page {pagination.page} of {Math.max(pagination.pages, 1)}</span>
            <div style={{ display: 'flex', gap: 7 }}>
              <button className="btn btn-quiet" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>Previous</button>
              <button className="btn btn-quiet" disabled={page >= pagination.pages} onClick={() => setPage((current) => current + 1)}>Next</button>
            </div>
          </div>
        </>}
      </section>
      <Modal open={Boolean(cancelTarget)} onClose={() => !saving && setCancelTarget(null)} role="alertdialog" ariaLabel="Confirm reservation cancellation">
        <div className="eyebrow">Reservation {cancelTarget?.code}</div>
        <h2 className="serif" style={{ margin: '4px 0 10px', fontSize: 28 }}>Cancel this reservation?</h2>
        <p className="muted" style={{ fontSize: 12 }}>This will release the booking and notify the live reservation list.</p>
        <div className="modal-footer">
          <button className="btn btn-quiet" disabled={saving} onClick={() => setCancelTarget(null)}>Keep reservation</button>
          <button className="btn" disabled={saving} style={{ color: '#e27e89' }} onClick={() => saveStatus(cancelTarget, 'cancelled')}>{saving ? 'Cancelling…' : 'Cancel reservation'}</button>
        </div>
      </Modal>
    </div>
  </DashboardLayout>
}
