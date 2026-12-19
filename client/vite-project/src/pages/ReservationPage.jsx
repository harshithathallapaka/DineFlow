import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Clock3, Copy, Search, Users, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { PublicHeader } from '../components/Layout'
import Modal from '../components/ui/Modal'
import { useApp } from '../context/AppContext'
import { endpoints } from '../api'

const slots = [[720, 930], [1140, 1410]].flatMap(([start, end]) => {
  const result = []
  for (let minute = start; minute <= end; minute += 30) {
    result.push(`${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`)
  }
  return result
})
const formatSlot = (slot) => {
  const [hours, minutes] = slot.split(':').map(Number)
  return new Date(2000, 0, 1, hours, minutes).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
}
const formatReservationDate = (value, options) => new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString('en', options)
const steps = ['Date', 'Time', 'Party', 'Your details']
export default function ReservationPage({ manageMode = false }) {
  const { user } = useApp()
  const [step, setStep] = useState(0)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [party, setParty] = useState(2)
  const [contact, setContact] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '', notes: '' })

  useEffect(() => {
    if (!user) return
    setContact((current) => ({
      ...current,
      name: current.name || user.name || '',
      email: current.email || user.email || '',
      phone: current.phone || user.phone || ''
    }))
  }, [user?.name, user?.email, user?.phone])
  const [reservation, setReservation] = useState(null)
  const [code, setCode] = useState('')
  const [found, setFound] = useState(null)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [availableSlots, setAvailableSlots] = useState(null)
  const [availabilityError, setAvailabilityError] = useState('')
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!date) {
      setAvailableSlots(null)
      setAvailabilityError('')
      setAvailabilityLoading(false)
      return undefined
    }
    let active = true
    setAvailableSlots(null)
    setAvailabilityError('')
    setAvailabilityLoading(true)
    setTime('')
    endpoints.reservations.availability({ date, partySize: party })
      .then(({ data }) => {
        const slotsData = Array.isArray(data) ? data : data?.slots
        if (!Array.isArray(slotsData)) throw new Error('The availability response did not include a slots list.')
        const openSlots = slotsData.filter((slot) => typeof slot === 'string' || slot.available).map((slot) => typeof slot === 'string' ? slot : slot.time)
        if (active) setAvailableSlots(openSlots)
      })
      .catch((requestError) => {
        console.error('Unable to load reservation availability:', requestError)
        if (active) {
          setAvailableSlots(null)
          setAvailabilityError(requestError.response?.data?.message || (
            requestError.response ? requestError.message : 'Cannot connect to the server. Please make sure the backend is running on port 5000.'
          ))
        }
      })
      .finally(() => {
        if (active) setAvailabilityLoading(false)
      })
    return () => { active = false }
  }, [date, party, availabilityAttempt])

  const today = new Date()
  const dates = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(today)
    day.setDate(today.getDate() + index)
    return day
  })
  const dateValue = (day) => `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
  const clearFieldError = (field) => setFieldErrors((current) => {
    const next = { ...current }
    delete next[field]
    return next
  })
  const showFieldError = (field) => fieldErrors[field] && <span role="alert" style={{ display: 'block', marginTop: 5, color: '#e27e89', fontSize: 10 }}>{fieldErrors[field]}</span>

  const next = () => {
    if (step === 0 && !date) return setFieldErrors({ date: 'Choose a date to continue.' })
    if (step === 1 && !time) return setFieldErrors({ time: 'Choose a time that works for you.' })
    setFieldErrors({})
    setError('')
    setStep((current) => Math.min(current + 1, 3))
  }
  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setFieldErrors({})
    const validationErrors = {}
    const normalizedPhone = contact.phone.trim().replace(/[\s()-]/g, '')
    if (!contact.name.trim()) validationErrors.name = 'Enter your name.'
    if (!/^(?:\+91)?[6-9]\d{9}$/.test(normalizedPhone)) {
      validationErrors.phone = 'Enter a valid 10-digit Indian number, with or without +91.'
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email.trim())) {
      validationErrors.email = 'Enter a valid email address.'
    }
    if (Object.keys(validationErrors).length) {
      setFieldErrors(validationErrors)
      return
    }
    setBusy(true)
    try {
      const { data } = await endpoints.reservations.create({
        date,
        time,
        partySize: Number(party),
        ...contact,
        name: contact.name.trim(),
        email: contact.email.trim(),
        phone: contact.phone.trim(),
        notes: contact.notes.trim()
      })
      const saved = data.reservation || data
      const confirmationCode = saved.code || saved.reservationCode
      if (!confirmationCode) throw new Error('The server did not return a reservation confirmation code.')
      const newReservation = { ...saved, code: confirmationCode, name: saved.name || contact.name, date: saved.date ? String(saved.date).slice(0, 10) : date, time: saved.slot || saved.time || time, party: saved.partySize || saved.party || party, email: saved.email || contact.email, phone: saved.phone || contact.phone }
      setReservation(newReservation)
      setError('')
    } catch (requestError) {
      console.error('Unable to create reservation:', requestError)
      const errors = requestError.response?.data?.errors
      if (Array.isArray(errors) && errors.length) {
        const nextFieldErrors = Object.fromEntries(errors.map(({ field, message, msg }) => [field, message || msg || 'Invalid value.']))
        setFieldErrors(nextFieldErrors)
        if (nextFieldErrors.date) setStep(0)
        else if (nextFieldErrors.time) setStep(1)
        else if (nextFieldErrors.partySize) setStep(2)
        setError('')
      } else {
        setError(requestError.response?.data?.message || requestError.message || 'We could not confirm the reservation. Please try again.')
      }
    } finally { setBusy(false) }
  }
  const findReservation = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await endpoints.reservations.byCode(code.trim())
      setFound(data.reservation || data)
    } catch (requestError) {
      console.error('Unable to find reservation:', requestError)
      setFound(null)
      setError(requestError.message || 'We couldn’t find that reservation code.')
    } finally { setBusy(false) }
  }
  const cancel = async () => {
    setBusy(true)
    try {
      await endpoints.reservations.cancel(found.code || found.reservationCode || code.trim())
    } catch (requestError) {
      console.error('Unable to cancel reservation:', requestError)
      setBusy(false)
      setConfirmCancel(false)
      toast.error(requestError.message || 'We could not cancel this reservation.')
      return
    }
    setBusy(false)
    setFound(null)
    setConfirmCancel(false)
    toast.success('Reservation cancelled. We hope to see you another time.')
  }
  const copyCode = async () => {
    try { await navigator.clipboard.writeText(reservation.code); toast.success('Reservation code copied') }
    catch { toast.error('Copy is unavailable in this browser. Your code is shown above.') }
  }

  return <main className="reservation-hero">
    <PublicHeader />
    <section style={{ position: 'relative', display: 'flex', minHeight: '100vh', alignItems: 'center', justifyContent: 'center', padding: '100px 20px 50px' }}>
      <div className="panel" style={{ width: 'min(660px,100%)', padding: 'clamp(20px,4vw,36px)', background: 'color-mix(in srgb,var(--surface) 92%,transparent)', backdropFilter: 'blur(18px)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 22 }}>
          <div><div className="eyebrow">{manageMode ? 'Your evening, at a glance' : 'A table awaits'}</div><h1 className="serif" style={{ margin: '4px 0 0', fontSize: 38, fontWeight: 500 }}>{manageMode ? 'Manage a reservation' : reservation ? 'It’s in the books.' : 'Make it an evening.'}</h1></div>
          <Link to="/" className="icon-btn" aria-label="Close and return home"><X size={15} /></Link>
        </div>
        {!manageMode && !reservation && <>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 28 }}>
            {steps.map((label, index) => <div key={label} style={{ display: 'flex', flex: index < steps.length - 1 ? 1 : 'none', alignItems: 'center' }}>
              <button onClick={() => index < step && setStep(index)} style={{ display: 'flex', alignItems: 'center', gap: 7, border: 0, padding: 0, color: index <= step ? 'var(--gold)' : 'var(--muted)', background: 'transparent', whiteSpace: 'nowrap' }}>
                <span style={{ display: 'grid', width: 25, height: 25, placeItems: 'center', border: `1px solid ${index <= step ? 'var(--gold)' : 'var(--line)'}`, borderRadius: '50%', fontSize: 10 }}>{index < step ? <Check size={12} /> : index + 1}</span><span className="step-label" style={{ fontSize: 10 }}>{label}</span>
              </button>
              {index < steps.length - 1 && <span style={{ flex: 1, height: 1, margin: '0 12px', background: 'var(--line)' }} />}
            </div>)}
          </div>
          {step === 0 && <div><label className="eyebrow">Choose your evening</label><div className="date-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7,minmax(0,1fr))', gap: 8, marginTop: 12 }}>
            {dates.map((day) => <button key={dateValue(day)} onClick={() => { setDate(dateValue(day)); clearFieldError('date') }} className="panel" style={{ padding: '12px 4px', borderColor: date === dateValue(day) ? 'var(--gold)' : 'var(--line)', color: date === dateValue(day) ? 'var(--gold)' : 'var(--text)', background: date === dateValue(day) ? 'rgba(201,162,77,.09)' : 'var(--raised)' }}><div className="muted" style={{ fontSize: 9 }}>{day.toLocaleDateString('en', { weekday: 'short' })}</div><div style={{ marginTop: 5, fontSize: 16, fontWeight: 600 }}>{day.getDate()}</div><div className="muted" style={{ marginTop: 2, fontSize: 8 }}>{day.toLocaleDateString('en', { month: 'short' })}</div></button>)}
          </div>{showFieldError('date')}<p className="muted" style={{ marginTop: 12, fontSize: 10 }}>For parties of 7 or more, call us at <a href="tel:+14155550100" style={{ color: 'var(--gold)' }}>+1 (415) 555-0100</a>.</p></div>}
          {step === 1 && <div><label className="eyebrow">A time that suits you</label>
            {availabilityLoading && <div className="panel-raised muted" style={{ marginTop: 12, padding: 18, textAlign: 'center', fontSize: 11 }}>Checking table availability…</div>}
            {availabilityError && <div role="alert" className="panel-raised" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12, padding: 14, color: '#e27e89', fontSize: 11 }}>
              <span>{availabilityError}</span>
              <button className="btn btn-quiet" onClick={() => setAvailabilityAttempt((attempt) => attempt + 1)}>Retry</button>
            </div>}
            {!availabilityLoading && !availabilityError && availableSlots && <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 9, marginTop: 12 }}>{slots.map((slot) => {
              const unavailable = !availableSlots.includes(slot)
              return <button key={slot} disabled={unavailable} onClick={() => { setTime(slot); clearFieldError('time') }} className="btn" style={{ minHeight: 47, opacity: unavailable ? .35 : 1, cursor: unavailable ? 'not-allowed' : 'pointer', borderColor: time === slot ? 'var(--gold)' : 'var(--line)', color: time === slot ? 'var(--gold)' : 'var(--text)', background: time === slot ? 'rgba(201,162,77,.1)' : 'var(--raised)' }}><Clock3 size={13} />{formatSlot(slot)}{unavailable && <span style={{ fontSize: 8 }}>Full</span>}</button>
            })}</div>}
            {showFieldError('time')}
          </div>}
          {step === 2 && <div><label className="eyebrow">How many at your table?</label><div className="panel" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, padding: 18 }}><div style={{ display: 'flex', alignItems: 'center', gap: 12 }}><Users color="var(--gold)" /><div><div style={{ fontSize: 13, fontWeight: 600 }}>Guests</div><div className="muted" style={{ marginTop: 4, fontSize: 10 }}>Children are welcome</div></div></div><div style={{ display: 'flex', alignItems: 'center', gap: 16 }}><button className="icon-btn" disabled={party <= 1} aria-label="Remove one guest" onClick={() => { setParty(party - 1); clearFieldError('partySize') }}>−</button><b style={{ minWidth: 18, textAlign: 'center' }}>{party}</b><button className="icon-btn" disabled={party >= 6} aria-label="Add one guest" onClick={() => { setParty(party + 1); clearFieldError('partySize') }}>+</button></div></div>{showFieldError('partySize')}<p className="muted" style={{ fontSize: 10 }}>For parties above six, please give our host a call.</p></div>}
          {step === 3 && <form onSubmit={submit}><label className="eyebrow">A few details for the host</label><div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 11, marginTop: 12 }}>
            <label className="field-label">Your name<input className="field" placeholder="First and last name" value={contact.name} onChange={(e) => { setContact({ ...contact, name: e.target.value }); clearFieldError('name') }} />{showFieldError('name')}</label>
            <label className="field-label">Phone number<input className="field" type="tel" autoComplete="tel" placeholder="9876543210 or +91 9876543210" value={contact.phone} onChange={(e) => { setContact({ ...contact, phone: e.target.value }); clearFieldError('phone') }} />{showFieldError('phone')}</label>
            <label className="field-label" style={{ gridColumn: '1 / -1' }}>Email address<input className="field" type="email" placeholder="you@example.com" value={contact.email} onChange={(e) => { setContact({ ...contact, email: e.target.value }); clearFieldError('email') }} />{showFieldError('email')}</label>
            <label className="field-label" style={{ gridColumn: '1 / -1' }}>Anything we should know? <span className="muted">(optional)</span><input className="field" placeholder="A birthday, dietary note, or favorite seat…" value={contact.notes} onChange={(e) => { setContact({ ...contact, notes: e.target.value }); clearFieldError('notes') }} />{showFieldError('notes')}</label>
          </div></form>}
          {error && <div role="alert" style={{ marginTop: 13, color: '#e27e89', fontSize: 11 }}>{error}</div>}
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 25, paddingTop: 18, borderTop: '1px solid var(--line)' }}>
            {step > 0 ? <button className="btn btn-quiet" onClick={() => { setError(''); setStep(step - 1) }}><ArrowLeft size={14} /> Back</button> : <Link to="/reservation/manage" className="muted" style={{ alignSelf: 'center', fontSize: 10 }}>Already booked? Manage here</Link>}
            {step < 3 ? <button className="btn btn-primary" disabled={step === 1 && (availabilityLoading || Boolean(availabilityError))} onClick={next}>Continue <ArrowRight size={14} /></button> : <button disabled={busy} className="btn btn-primary" onClick={submit}>{busy ? 'Confirming…' : 'Confirm reservation'} <Check size={14} /></button>}
          </div>
        </>}
        {!manageMode && reservation && <div>
          <div className="ticket" style={{ position: 'relative', overflow: 'hidden', marginTop: 15, border: '1px solid rgba(201,162,77,.35)', borderRadius: 16, padding: 23, background: 'linear-gradient(135deg,rgba(201,162,77,.13),rgba(201,162,77,.025))' }}>
            <div className="eyebrow">Reservation confirmed</div><div className="serif" style={{ margin: '5px 0 15px', fontSize: 30 }}>We’ve saved you a seat, {reservation.name.split(' ')[0]}.</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, padding: '15px 0', borderTop: '1px dashed rgba(201,162,77,.3)', borderBottom: '1px dashed rgba(201,162,77,.3)' }}>
              <div><div className="muted" style={{ fontSize: 9 }}>DATE</div><b style={{ display: 'block', marginTop: 5, fontSize: 11 }}>{formatReservationDate(reservation.date, { month: 'short', day: 'numeric' })}</b></div>
              <div><div className="muted" style={{ fontSize: 9 }}>TIME</div><b style={{ display: 'block', marginTop: 5, fontSize: 11 }}>{reservation.time}</b></div>
              <div><div className="muted" style={{ fontSize: 9 }}>PARTY</div><b style={{ display: 'block', marginTop: 5, fontSize: 11 }}>{reservation.party} guests</b></div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 17 }}><div><div className="muted" style={{ fontSize: 9 }}>YOUR CONFIRMATION CODE</div><b style={{ display: 'block', marginTop: 4, color: 'var(--gold)', fontSize: 19, letterSpacing: '.12em' }}>{reservation.code}</b></div><button className="btn" onClick={copyCode}><Copy size={13} /> Copy code</button></div>
          </div>
          <p className="muted" style={{ textAlign: 'center', fontSize: 10 }}>We sent the details to {reservation.email}. We can’t wait to welcome you.</p>
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 20 }}><Link to="/" className="btn btn-quiet">Back to Rasoi Royale</Link></div>
        </div>}
        {manageMode && !found && <form onSubmit={findReservation}>
          <p className="muted" style={{ marginTop: 0, fontSize: 12, lineHeight: 1.7 }}>Enter the confirmation code from your email to view or cancel a reservation.</p>
          <label className="field-label">Confirmation code<div style={{ position: 'relative' }}><Search size={15} style={{ position: 'absolute', top: 14, left: 13, color: 'var(--muted)' }} /><input className="field" placeholder="e.g. EL-A1B2-34 or RSV-4821" value={code} onChange={(e) => { setCode(e.target.value); setError('') }} style={{ paddingLeft: 38, textTransform: 'uppercase' }} /></div></label>
          {error && <div role="alert" style={{ marginTop: 10, color: '#e27e89', fontSize: 11 }}>{error}</div>}
          <button disabled={busy} className="btn btn-primary" style={{ width: '100%', marginTop: 16 }}>{busy ? 'Searching…' : 'Find my reservation'} <ArrowRight size={14} /></button>
          <div style={{ marginTop: 15, textAlign: 'center' }}><Link to="/reserve" className="muted" style={{ fontSize: 10 }}>Need to make a reservation instead?</Link></div>
        </form>}
        {manageMode && found && <div className="panel" style={{ marginTop: 10, padding: 20 }}>
          <div className={`badge ${found.status === 'cancelled' || found.status === 'no_show' ? 'red' : 'green'}`}>
            {String(found.status || 'confirmed').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())}
          </div>
          <h2 className="serif" style={{ margin: '13px 0 5px', fontSize: 29 }}>{found.name || found.guest}</h2>
          <p className="muted" style={{ fontSize: 11 }}>Confirmation <b style={{ color: 'var(--gold)' }}>{found.code || found.id}</b>{found.table?.number ? ` · Table ${found.table.number}` : ''}</p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 13, marginTop: 18, paddingTop: 15, borderTop: '1px solid var(--line)' }}><div><div className="eyebrow">Date</div><div style={{ marginTop: 5, fontSize: 12 }}>{formatReservationDate(found.date, { weekday: 'long', month: 'long', day: 'numeric' })}</div></div><div><div className="eyebrow">Time</div><div style={{ marginTop: 5, fontSize: 12 }}>{found.slot || found.time}</div></div><div><div className="eyebrow">Party size</div><div style={{ marginTop: 5, fontSize: 12 }}>{found.partySize || found.party} guests</div></div><div><div className="eyebrow">Phone</div><div style={{ marginTop: 5, fontSize: 12 }}>{found.phone}</div></div></div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 20 }}><button className="btn btn-quiet" onClick={() => { setFound(null); setCode('') }}>Look up another</button>{(found.status || 'confirmed') === 'confirmed' && <button className="btn" style={{ color: '#e27e89' }} onClick={() => setConfirmCancel(true)}>Cancel reservation</button>}</div>
        </div>}
      </div>
    </section>
    <Modal open={confirmCancel} onClose={() => setConfirmCancel(false)} role="alertdialog" ariaLabelledBy="cancel-title">
      <h2 id="cancel-title" className="serif" style={{ margin: 0, fontSize: 28 }}>Cancel this evening?</h2>
      <p className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>Your table will be released. You can always make another reservation when the time is right.</p>
      <div className="modal-footer"><button className="btn btn-quiet" disabled={busy} onClick={() => setConfirmCancel(false)}>Keep reservation</button><button className="btn" disabled={busy} style={{ color: '#e27e89' }} onClick={cancel}>{busy ? 'Cancelling…' : 'Yes, cancel it'}</button></div>
    </Modal>
  </main>
}