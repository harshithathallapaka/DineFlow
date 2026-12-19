import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import { endpoints, useMock } from '../api'
import {
  categories as seedCategories,
  initialOrders,
  initialTables,
  menuItems as initialMenuItems,
  reservations as initialReservations
} from '../data/mockData'
import { useSocket } from '../hooks/useSocket'
import { useAuthStore } from '../store/authStore'
import { useCartStore } from '../store/cartStore'
import { useThemeStore } from '../store/themeStore'
import { useLanguageStore } from '../store/languageStore'
import { pickDishPhoto } from '../utils/menuImages'
import { clearAuthSession, getAuthToken, saveAuthSession } from '../utils/authSession'

const AppContext = createContext(null)
const statusLabel = (status = 'available') => String(status || 'available').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
const listFrom = (data) => Array.isArray(data) ? data.filter(Boolean) : Array.isArray(data?.items) ? data.items.filter(Boolean) : []
const readMockRequests = () => {
  if (!useMock) return []
  try {
    const stored = JSON.parse(localStorage.getItem('dineflow_order_requests') || '[]')
    return Array.isArray(stored) ? stored.filter(Boolean) : []
  } catch (error) {
    console.error('Unable to read saved demo customer requests:', error)
    return []
  }
}

const formatElapsed = (startTime, endTime = Date.now()) => {
  const startMs = startTime ? new Date(startTime).getTime() : NaN
  if (!Number.isFinite(startMs)) return '00:00'
  const diffSec = Math.max(0, Math.floor((endTime - startMs) / 1000))
  const mins = Math.floor(diffSec / 60)
  const secs = diffSec % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

const toMenuItem = (item) => ({
  ...item,
  id: item.id || item._id,
  category: typeof item.category === 'object' ? item.category.name : item.category,
  categoryId: typeof item.category === 'object' ? (item.category._id || item.category.id) : (item.categoryId || item.category),
  veg: item.foodType === 'veg' || item.foodType === 'jain',
  popular: item.isBestseller ? 99 : 75,
  prep: item.prepTimeMin ?? item.prep ?? 15,
  spice: item.spiceLevel ?? item.spice ?? 0,
  available: item.isAvailable ?? item.available ?? true,
  image: pickDishPhoto(item)
})

const toTable = (table) => ({
  ...table,
  id: table.id || table._id,
  label: table.name,
  name: table.number || table.name,
  seats: table.capacity ?? table.seats,
  status: statusLabel(table.status)
})

const toReservation = (reservation) => {
  const guest = String(reservation.name || reservation.guest || 'Guest')
  const table = reservation.table
  return {
    ...reservation,
    id: reservation.id || reservation._id,
    guest,
    party: reservation.partySize || reservation.party,
    table: table && typeof table === 'object' ? table.number || table.name || '—' : table || '—',
    time: reservation.slot || reservation.time,
    status: statusLabel(reservation.status || 'confirmed'),
    initials: guest.split(' ').map((word) => word[0]).join('')
  }
}

const toOrderRequest = (request) => ({
  ...request,
  id: request.id || request._id,
  table: request.table || null
})

const resolveTableName = (tableValue, tableList = []) => {
  if (tableValue && typeof tableValue === 'object') return tableValue.number || tableValue.name || 'T01'
  if (typeof tableValue === 'string') {
    const matched = tableList.find((entry) => String(entry.id) === tableValue || String(entry._id) === tableValue || entry.name === tableValue)
    return matched ? matched.name : tableValue
  }
  return 'T01'
}

const toTicket = (record, isKot = false, tableList = []) => {
  const order = isKot ? record.order || {} : record
  const table = isKot ? record.table || order.table : order.table
  const kotItemIds = isKot && Array.isArray(record.items) ? new Set(record.items.map((item) => String(item?._id || item))) : null
  const orderItems = kotItemIds ? (order.items || []).filter((item) => kotItemIds.has(String(item._id))) : (order.items || [])
  const items = orderItems.map((item) => ({
    ...item,
    id: item._id || item.id,
    name: item.name,
    qty: item.qty,
    note: item.instructions || item.note || '',
    station: item.menuItem?.station || item.station,
    kotStatus: item.kotStatus || 'pending'
  }))
  const rawStatus = isKot ? record.status : (items[0]?.kotStatus || order.status || 'pending')
  const created = record.pendingAt || record.createdAt || order.createdAt
  const createdAtMs = created ? new Date(created).getTime() : Date.now()
  const servedAtMs = record.servedAt ? new Date(record.servedAt).getTime() : null
  return {
    id: record.id || record._id,
    orderId: order.id || order._id || record.orderId,
    tableId: typeof table === 'object' ? (table._id || table.id) : table,
    table: resolveTableName(table, tableList),
    guest: order.guest || 'Dining guests',
    notes: order.notes || record.notes || '',
    time: created ? new Date(created).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : 'Just now',
    status: statusLabel(rawStatus),
    orderStatus: order.status ? statusLabel(order.status) : undefined,
    subtotal: order.subtotal,
    items,
    elapsed: formatElapsed(created, servedAtMs || Date.now()),
    createdAtMs,
    servedAtMs,
    station: items[0]?.station,
    kotNumber: record.kotNumber
  }
}

const toOrderRecord = (order, tableList = []) => {
  const items = (order.items || []).map((item) => ({
    ...item,
    id: item._id || item.id,
    name: item.name,
    price: item.price,
    qty: item.qty,
    note: item.instructions || item.note || '',
    kotStatus: statusLabel(item.kotStatus || 'pending')
  }))
  const created = order.createdAt
  const derivedStatus = items.length && items.every((i) => i.kotStatus === 'Served')
    ? 'Served'
    : items.some((i) => i.kotStatus === 'Ready')
      ? 'Ready'
      : items.some((i) => i.kotStatus === 'Preparing')
        ? 'Preparing'
        : 'Pending'
  return {
    id: order.id || order._id,
    orderId: order.id || order._id,
    tableId: typeof order.table === 'object' ? (order.table._id || order.table.id) : order.table,
    table: resolveTableName(order.table, tableList),
    guest: order.guest || 'Dining guests',
    notes: order.notes || '',
    subtotal: Number(order.subtotal) || items.reduce((sum, item) => sum + (Number(item.price) || 0) * (Number(item.qty) || 0), 0),
    orderStatus: String(order.status || 'open').toLowerCase(),
    status: derivedStatus,
    time: created ? new Date(created).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : 'Just now',
    items
  }
}

const playRequestTone = () => {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return
  try {
    const audio = new AudioContextClass()
    const oscillator = audio.createOscillator()
    const gain = audio.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.setValueAtTime(0.08, audio.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.18)
    oscillator.connect(gain)
    gain.connect(audio.destination)
    oscillator.start()
    oscillator.stop(audio.currentTime + 0.18)
    oscillator.onended = () => audio.close()
  } catch (error) {
    console.warn('Unable to play the customer request notification sound:', error)
  }
}

export function AppProvider({ children }) {
  const theme = useThemeStore((state) => state.theme)
  const setTheme = useThemeStore((state) => state.setTheme)
  const language = useLanguageStore((state) => state.language)
  const toggleLanguage = useLanguageStore((state) => state.toggleLanguage)
  const user = useAuthStore((state) => state.user)
  const authLoading = useAuthStore((state) => state.isLoading)
  const cart = useCartStore((state) => state.cart)
  const storeAddToCart = useCartStore((state) => state.add)
  const storeSetQuantity = useCartStore((state) => state.setQuantity)
  const storeSetItemNote = useCartStore((state) => state.setItemNote)
  const clearCart = useCartStore((state) => state.clear)

  const [tables, setTables] = useState(useMock ? initialTables : [])
  const [orders, setOrders] = useState(useMock ? initialOrders : [])
  const [activeOrders, setActiveOrders] = useState(useMock ? initialOrders.map((o) => ({ ...o, orderId: o.id, orderStatus: 'open', subtotal: 0 })) : [])
  const [menuItems, setMenuItems] = useState(useMock ? initialMenuItems : [])
  const [categories, setCategories] = useState(useMock ? seedCategories : [])
  const [menuLoading, setMenuLoading] = useState(!useMock)
  const [liveReservations, setLiveReservations] = useState(useMock ? initialReservations : [])
  const [orderRequests, setOrderRequests] = useState(readMockRequests)
  const [orderRequestsLoading, setOrderRequestsLoading] = useState(false)
  const [orderRequestsError, setOrderRequestsError] = useState('')
  const [orderRequestsReload, setOrderRequestsReload] = useState(0)
  const [liveConnected, setLiveConnected] = useState(false)
  const [waiterLoading, setWaiterLoading] = useState(false)
  const [waiterError, setWaiterError] = useState('')
  const [waiterReload, setWaiterReload] = useState(0)
  const [kitchenLoading, setKitchenLoading] = useState(false)
  const [kitchenError, setKitchenError] = useState('')
  const [kitchenReload, setKitchenReload] = useState(0)
  const seenOrderRequestIds = useRef(new Set())
  const tablesRef = useRef(tables)
  tablesRef.current = tables

  useEffect(() => {
    const token = getAuthToken()
    if (useMock || !token || token === 'mock-session-token') {
      useAuthStore.getState().finishHydration()
      return
    }
    let active = true
    endpoints.me()
      .then(({ data }) => {
        if (!active) return
        if (data?.user) {
          saveAuthSession(data.user, token)
          useAuthStore.getState().setUser(data.user)
        } else {
          useAuthStore.getState().finishHydration()
        }
      })
      .catch(() => {
        if (!active) return
        const currentRole = useAuthStore.getState().user?.role
        clearAuthSession(currentRole)
        useAuthStore.getState().clearUser()
      })
    return () => { active = false }
  }, [])

  const refreshMenu = useCallback(async () => {
    if (useMock) return
    setMenuLoading(true)
    try {
      const [menuRes, catRes] = await Promise.all([
        endpoints.menu.list({ limit: 100 }),
        endpoints.categories.list()
      ])
      setMenuItems(listFrom(menuRes.data?.data ?? menuRes.data).map(toMenuItem))
      const catRows = listFrom(catRes.data?.data ?? catRes.data)
      if (catRows.length) setCategories(catRows.map((entry) => entry.name).filter(Boolean))
    } catch (error) {
      console.error('Unable to load menu:', error)
      toast.error('Could not load menu. Please refresh to retry.')
    } finally {
      setMenuLoading(false)
    }
  }, [])

  const refreshTables = useCallback(async () => {
    if (useMock || !user) return
    try {
      const { data } = await endpoints.tables.list({ limit: 100 })
      setTables(listFrom(data?.data ?? data).map(toTable))
    } catch (error) {
      console.error('Unable to load tables:', error)
    }
  }, [user])

  const refreshOrders = useCallback(async () => {
    if (useMock || !user) return
    try {
      const [kotsRes, ordersRes] = await Promise.all([
        endpoints.kots.list({ limit: 100 }),
        endpoints.orders.list({ limit: 100 })
      ])
      const loadedTables = tablesRef.current
      setOrders(listFrom(kotsRes.data?.data ?? kotsRes.data).map((record) => toTicket(record, true, loadedTables)))
      const allOrders = listFrom(ordersRes.data?.data ?? ordersRes.data)
      setActiveOrders(allOrders.filter((o) => o.status === 'open' || o.status === 'billed').map((o) => toOrderRecord(o, loadedTables)))
    } catch (error) {
      console.error('Unable to load orders:', error)
    }
  }, [user])

  useEffect(() => {
    if (useMock) return undefined
    let active = true
    const loadPublicMenu = async () => {
      setMenuLoading(true)
      try {
        const [menuRes, catRes] = await Promise.all([
          endpoints.menu.list({ limit: 100 }),
          endpoints.categories.list()
        ])
        if (!active) return
        setMenuItems(listFrom(menuRes.data?.data ?? menuRes.data).map(toMenuItem))
        const catRows = listFrom(catRes.data?.data ?? catRes.data)
        setCategories(catRows.map((entry) => entry.name).filter(Boolean))
      } catch (error) {
        if (active) {
          console.error('Unable to load menu:', error)
          toast.error('Could not load menu. Please refresh to retry.')
        }
      } finally {
        if (active) setMenuLoading(false)
      }
    }
    if (user?.role !== 'waiter') loadPublicMenu()

    const loadStaffData = async () => {
      if (user?.role === 'kitchen') {
        setKitchenLoading(true)
        setKitchenError('')
      }
      try {
        const [tableRes, kotRes, orderRes] = await Promise.all([
          endpoints.tables.list({ limit: 100 }),
          endpoints.kots.list({ limit: 100 }),
          endpoints.orders.list({ limit: 100 })
        ])
        if (!active) return
        const loadedTables = listFrom(tableRes.data?.data ?? tableRes.data).map(toTable)
        setTables(loadedTables)
        setOrders(listFrom(kotRes.data?.data ?? kotRes.data).map((record) => toTicket(record, true, loadedTables)))
        const allOrders = listFrom(orderRes.data?.data ?? orderRes.data)
        setActiveOrders(allOrders.filter((o) => o.status === 'open' || o.status === 'billed').map((o) => toOrderRecord(o, loadedTables)))
      } catch (error) {
        if (active) {
          console.error('Unable to load workspace data:', error)
          if (user?.role === 'kitchen') setKitchenError(error.message || 'Could not load kitchen tickets.')
          else toast.error('Could not load workspace data. Please refresh to retry.')
        }
      } finally {
        if (active && user?.role === 'kitchen') setKitchenLoading(false)
      }
    }

    if (user && ['admin', 'kitchen'].includes(user.role)) {
      loadStaffData()
    }
    return () => { active = false }
  }, [user?.id, user?.role, kitchenReload])

  useEffect(() => {
    if (useMock || user?.role !== 'waiter') {
      setWaiterLoading(false)
      setWaiterError('')
      return undefined
    }
    let active = true
    setMenuLoading(true)
    const loadWaiterData = async () => {
      setWaiterLoading(true)
      setWaiterError('')
      try {
        const today = new Date()
        const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
        const [menuResponse, catResponse, tableResponse, kotResponse, orderResponse, reservationResponse] = await Promise.all([
          endpoints.menu.list({ limit: 100 }),
          endpoints.categories.list(),
          endpoints.tables.list({ limit: 100 }),
          endpoints.kots.list({ limit: 100 }),
          endpoints.orders.list({ limit: 100 }),
          endpoints.reservations.list({ date: todayDate, limit: 100 })
        ])
        if (!active) return
        setMenuItems(listFrom(menuResponse.data?.data ?? menuResponse.data).map(toMenuItem))
        const catRows = listFrom(catResponse.data?.data ?? catResponse.data)
        setCategories(catRows.map((entry) => entry.name).filter(Boolean))
        const loadedTables = listFrom(tableResponse.data?.data ?? tableResponse.data).map(toTable)
        setTables(loadedTables)
        setOrders(listFrom(kotResponse.data?.data ?? kotResponse.data).map((record) => toTicket(record, true, loadedTables)))
        const allOrders = listFrom(orderResponse.data?.data ?? orderResponse.data)
        setActiveOrders(allOrders.filter((o) => o.status === 'open' || o.status === 'billed').map((o) => toOrderRecord(o, loadedTables)))
        setLiveReservations(listFrom(reservationResponse.data?.data ?? reservationResponse.data).map(toReservation))
      } catch (error) {
        if (active) {
          console.error('Unable to load waiter dashboard:', error)
          setWaiterError(error.response?.data?.message || error.message || 'Could not load waiter data.')
        }
      } finally {
        if (active) {
          setWaiterLoading(false)
          setMenuLoading(false)
        }
      }
    }
    loadWaiterData()
    return () => { active = false }
  }, [user?.id, user?.role, waiterReload])

  useEffect(() => {
    if (!useMock) return undefined
    const syncRequests = (requests) => {
      if (!Array.isArray(requests)) return
      const safeRequests = requests.filter(Boolean)
      setOrderRequests((current) => JSON.stringify(current) === JSON.stringify(safeRequests) ? current : safeRequests)
    }
    const handleChanged = (event) => syncRequests(event.detail)
    const handleStorage = (event) => {
      if (event.key === 'dineflow_order_requests') syncRequests(readMockRequests())
    }
    window.addEventListener('dineflow-order-requests-changed', handleChanged)
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener('dineflow-order-requests-changed', handleChanged)
      window.removeEventListener('storage', handleStorage)
    }
  }, [])

  useEffect(() => {
    if (!useMock) return
    try {
      const requests = orderRequests ?? []
      localStorage.setItem('dineflow_order_requests', JSON.stringify(requests))
      window.dispatchEvent(new CustomEvent('dineflow-order-requests-changed', { detail: requests }))
    } catch (error) {
      console.error('Unable to save demo customer requests:', error)
    }
  }, [orderRequests])

  useEffect(() => {
    if (useMock || user?.role !== 'waiter') {
      if (!useMock) setOrderRequests([])
      setOrderRequestsLoading(false)
      setOrderRequestsError('')
      return undefined
    }
    let active = true
    const loadRequests = async () => {
      setOrderRequestsLoading(true)
      setOrderRequestsError('')
      try {
        const { data } = await endpoints.orderRequests.list({ status: 'pending', limit: 100 })
        if (active) setOrderRequests(listFrom(data?.data ?? data).map(toOrderRequest))
      } catch (error) {
        if (active) {
          console.error('Unable to load customer requests:', error)
          setOrderRequestsError(error.response?.data?.message || error.message || 'Could not load customer requests.')
        }
      } finally {
        if (active) setOrderRequestsLoading(false)
      }
    }
    loadRequests()
    return () => { active = false }
  }, [user?.id, user?.role, orderRequestsReload])

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark')
  const login = (role, email, token = 'mock-session-token', name, id, phone = '') => {
    const normalizedRole = String(role || '').toLowerCase()
    const account = { ...(id ? { id } : {}), role: normalizedRole, email, ...(phone ? { phone } : {}), name: name || email?.split('@')[0] || normalizedRole }
    if (!useMock && user?.role !== normalizedRole) {
      setTables([])
      setOrders([])
      setActiveOrders([])
      setLiveReservations([])
      setOrderRequests([])
    }
    saveAuthSession(account, token)
    useAuthStore.getState().setUser(account)
    return account
  }
  const logout = () => {
    const currentRole = useAuthStore.getState().user?.role
    clearAuthSession(currentRole)
    useAuthStore.getState().clearUser()
    if (!useMock) {
      setTables([])
      setOrders([])
      setActiveOrders([])
      setLiveReservations([])
      setOrderRequests([])
    }
  }
  const addToCart = (item) => storeAddToCart(item)
  const setQuantity = (id, qty) => storeSetQuantity(id, qty)
  const setItemNote = (id, note) => storeSetItemNote(id, note)

  const createOrder = async (table = 'T01', existingOrderId = null, orderNotes = '') => {
    if (!cart.length) return null
    let ticket
    let orderDoc
    if (useMock) {
      ticket = {
        id: `K-${1043 + Math.max(0, orders.length - initialOrders.length)}`,
        orderId: existingOrderId || `O-${Date.now()}`,
        table,
        guest: 'New order',
        notes: orderNotes,
        time: new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }),
        status: 'Pending',
        items: cart.map(({ name, price, qty, note, station }) => ({ name, price, qty, note, station, kotStatus: 'Pending' })),
        elapsed: '00:00',
        createdAtMs: Date.now()
      }
      setActiveOrders((current) => [ticket, ...current.filter((entry) => entry.orderId !== ticket.orderId)])
    } else {
      const tableRecord = tables.find((entry) => entry.name === table || String(entry.id) === String(table))
      if (!tableRecord) throw new Error('Choose a valid table before sending the order.')
      const existingOpenOrder = existingOrderId
        || activeOrders.find((entry) => (entry.tableId === tableRecord.id || entry.table === tableRecord.name) && entry.orderStatus === 'open')?.orderId
        || (tableRecord.status === 'Occupied' && tableRecord.currentOrder ? String(tableRecord.currentOrder) : null)
      const request = {
        items: cart.map(({ id, qty, note }) => ({ menuItem: id, qty, instructions: note || '' })),
        ...(orderNotes ? { notes: orderNotes } : {})
      }
      const { data } = existingOpenOrder
        ? await endpoints.orders.addItems(existingOpenOrder, request)
        : await endpoints.orders.create({ ...request, tableId: tableRecord.id })
      if (!data?.kot || !data?.order) throw new Error('The server did not return the order and kitchen ticket.')
      ticket = toTicket(data.kot, true, tablesRef.current)
      ticket.orderId = data.order._id || data.order.id
      orderDoc = toOrderRecord(data.order, tablesRef.current)
      setActiveOrders((current) => [orderDoc, ...current.filter((entry) => entry.orderId !== orderDoc.orderId)])
    }
    setOrders((current) => [ticket, ...current.filter((entry) => entry.id !== ticket.id)])
    window.dispatchEvent(new CustomEvent('dineflow-new-order'))
    setTables((current) => current.map((entry) => entry.name === table || String(entry.id) === String(table)
      ? { ...entry, status: 'Occupied', currentOrder: ticket.orderId }
      : entry))
    clearCart()
    return ticket
  }

  const onOrder = useCallback((record) => {
    if (!record || typeof record !== 'object') return
    window.dispatchEvent(new CustomEvent('dineflow-customer-update', { detail: record }))
    const loadedTables = tablesRef.current
    if (record.kotNumber && record.order) {
      const ticket = toTicket(record, true, loadedTables)
      setOrders((current) => [ticket, ...current.filter((entry) => entry.id !== ticket.id)])
      return
    }
    if (Array.isArray(record.items)) {
      const orderRecord = toOrderRecord(record, loadedTables)
      if (orderRecord.orderStatus === 'paid' || orderRecord.orderStatus === 'cancelled') {
        setActiveOrders((current) => current.filter((entry) => entry.orderId !== orderRecord.orderId))
      } else {
        setActiveOrders((current) => [orderRecord, ...current.filter((entry) => entry.orderId !== orderRecord.orderId)])
      }
      if (user?.role === 'kitchen') return
      setOrders((current) => {
        const exists = current.some((entry) => entry.orderId === orderRecord.orderId)
        if (exists) return current
        const ticket = toTicket(record, false, loadedTables)
        return [ticket, ...current]
      })
      return
    }
    if (record.id && record.status) {
      const next = statusLabel(record.status)
      setActiveOrders((current) => current.map((entry) => entry.orderId === record.id ? { ...entry, status: next } : entry))
      setOrders((current) => current.map((entry) => entry.orderId === record.id ? { ...entry, status: next } : entry))
    }
  }, [user?.role])

  const onKotStatus = useCallback((payload) => {
    if (!payload || typeof payload !== 'object') return
    window.dispatchEvent(new CustomEvent('dineflow-customer-update', { detail: payload }))
    const id = payload.id || payload.kot?._id
    const orderId = payload.orderId || payload.kot?.order
    if (!id) return
    const nextStatus = statusLabel(payload.status || payload.kot?.status)
    const servedAtMs = nextStatus === 'Served' ? (payload.kot?.servedAt ? new Date(payload.kot.servedAt).getTime() : Date.now()) : null
    setOrders((current) => current.map((ticket) => ticket.id === id
      ? { ...ticket, status: nextStatus, ...(servedAtMs ? { servedAtMs } : {}) }
      : ticket))
    if (orderId) {
      const kotItemIds = Array.isArray(payload.kot?.items) ? new Set(payload.kot.items.map(String)) : null
      setActiveOrders((current) => current.map((order) => {
        if (order.orderId !== String(orderId)) return order
        const updatedItems = order.items.map((item) => (!kotItemIds || kotItemIds.has(String(item.id || item._id)))
          ? { ...item, kotStatus: nextStatus }
          : item)
        return { ...order, status: nextStatus, items: updatedItems }
      }))
    }
  }, [])

  const onTableStatus = useCallback((payload) => {
    if (!payload || typeof payload !== 'object' || !payload.id) return
    const nextStatus = statusLabel(payload.status)
    setTables((current) => current.map((table) => table.id === payload.id || table.name === payload.id
      ? { ...table, status: nextStatus, ...(nextStatus === 'Available' ? { currentOrder: null } : {}) }
      : table))
    if (nextStatus === 'Available') {
      setActiveOrders((current) => current.filter((order) => order.tableId !== payload.id && order.table !== payload.id))
    }
  }, [])

  const onReservation = useCallback((reservation) => {
    if (!reservation || typeof reservation !== 'object') return
    setLiveReservations((current) => [toReservation(reservation), ...current.filter((item) => item.id !== (reservation.id || reservation._id))])
  }, [])

  const onReservationCancelled = useCallback((reservation) => {
    if (!reservation || typeof reservation !== 'object') return
    setLiveReservations((current) => current.map((item) => item.id === (reservation.id || reservation._id) ? toReservation(reservation) : item))
  }, [])

  const onReservationStatus = useCallback((reservation) => {
    if (!reservation || typeof reservation !== 'object') return
    setLiveReservations((current) => current.map((item) => item.id === (reservation.id || reservation._id) ? toReservation(reservation) : item))
  }, [])

  const onLowStock = useCallback((item) => {
    if (!item || typeof item !== 'object' || !item.name) return
    toast(`Low stock: ${item.name}`, { icon: '⚠️' })
  }, [])

  const onOrderRequestNew = useCallback((request) => {
    if (!request || typeof request !== 'object') return
    const normalized = toOrderRequest(request)
    setOrderRequests((current) => [normalized, ...current.filter((entry) => entry.id !== normalized.id)])
    if (!seenOrderRequestIds.current.has(normalized.id)) {
      seenOrderRequestIds.current.add(normalized.id)
      const tableName = normalized.table?.number || normalized.table?.name || 'a table'
      toast(`Table ${tableName} wants to order`, { icon: '🔔' })
      playRequestTone()
    }
  }, [])

  const onOrderRequestUpdated = useCallback((request) => {
    if (!request || typeof request !== 'object') return
    window.dispatchEvent(new CustomEvent('dineflow-customer-update', { detail: request }))
    const normalized = toOrderRequest(request)
    if (normalized.status === 'pending') {
      setOrderRequests((current) => [normalized, ...current.filter((entry) => entry.id !== normalized.id)])
    } else {
      setOrderRequests((current) => current.filter((entry) => entry.id !== normalized.id))
    }
  }, [])

  const onConnect = useCallback(() => setLiveConnected(true), [])
  const onDisconnect = useCallback(() => setLiveConnected(false), [])
  const onError = useCallback((error) => { setLiveConnected(false); console.error('Socket.IO connection failed:', error?.message || error) }, [])

  useSocket({
    authenticated: Boolean(user),
    userKey: user?.id || user?.email || '',
    onOrder,
    onKotStatus,
    onTableStatus,
    onReservation,
    onReservationCancelled,
    onReservationStatus,
    onLowStock,
    onOrderRequestNew,
    onOrderRequest: onOrderRequestUpdated,
    onConnect,
    onDisconnect,
    onError
  })

  const value = useMemo(() => ({
    theme, toggleTheme, language, toggleLanguage, user, authLoading, login, logout,
    tables, setTables, orders, setOrders, activeOrders, setActiveOrders,
    liveReservations, setLiveReservations, liveConnected,
    orderRequests, setOrderRequests, orderRequestsLoading, orderRequestsError,
    retryOrderRequests: () => setOrderRequestsReload((value) => value + 1),
    pendingRequestCount: orderRequests.filter((request) => request?.status === 'pending').length,
    waiterLoading, waiterError, retryWaiterData: () => setWaiterReload((value) => value + 1),
    kitchenLoading, kitchenError, retryKitchenData: () => setKitchenReload((value) => value + 1),
    cart, addToCart, setQuantity, setItemNote, clearCart, createOrder,
    menuItems, setMenuItems, menuLoading, categories, setCategories,
    refreshMenu, refreshTables, refreshOrders
  }), [
    theme, language, toggleLanguage, user, authLoading, tables, orders, activeOrders,
    cart, liveReservations, liveConnected, orderRequests, orderRequestsLoading, orderRequestsError,
    waiterLoading, waiterError, kitchenLoading, kitchenError, menuItems, menuLoading, categories,
    refreshMenu, refreshTables, refreshOrders
  ])

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export const useApp = () => {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used within AppProvider')
  return context
}
