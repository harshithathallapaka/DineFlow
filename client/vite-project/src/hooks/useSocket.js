import { useEffect, useRef } from 'react'
import { io } from 'socket.io-client'
import { useMock } from '../api'
import { getAuthToken } from '../utils/authSession'

const isPayload = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)

export function useSocket(handlers) {
  const handlerRef = useRef(handlers)
  const socketRef = useRef(null)
  handlerRef.current = handlers
  const authenticated = Boolean(handlers.authenticated)
  const userKey = handlers.userKey || ''
  const allowGuest = Boolean(handlers.allowGuest)
  const requestId = handlers.requestId
  const requestToken = handlers.requestToken
  useEffect(() => {
    if (useMock || (!authenticated && !allowGuest)) return undefined
    const url = import.meta.env.VITE_SOCKET_URL
    if (!url) {
      console.error('Live mode requires VITE_SOCKET_URL to enable real-time updates.')
      return undefined
    }
    let socket
    try {
      socket = io(url, {
        auth: { token: getAuthToken() || undefined },
        transports: ['websocket', 'polling']
      })
    } catch (error) {
      console.error('Unable to initialize Socket.IO:', error)
      handlerRef.current.onError?.(error)
      return undefined
    }
    socketRef.current = socket
    socket.on('connect', (...args) => {
      handlerRef.current.onConnect?.(...args)
      const activeRequestId = handlerRef.current.requestId
      const activeRequestToken = handlerRef.current.requestToken
      if (activeRequestId && activeRequestToken) socket.emit('orderRequest:subscribe', activeRequestId, activeRequestToken)
    })
    socket.on('disconnect', (...args) => handlerRef.current.onDisconnect?.(...args))
    socket.on('connect_error', (...args) => handlerRef.current.onError?.(...args))
    socket.on('order:new', (order) => {
      if (!isPayload(order)) return
      handlerRef.current.onOrder?.(order)
      window.dispatchEvent(new CustomEvent('dineflow-new-order'))
    })
    socket.on('order:updated', (order) => {
      if (isPayload(order)) handlerRef.current.onOrder?.(order)
    })
    socket.on('kot:new', (kot) => {
      if (!isPayload(kot)) return
      handlerRef.current.onOrder?.(kot)
      window.dispatchEvent(new CustomEvent('dineflow-new-order'))
    })
    socket.on('kot:statusUpdated', (payload) => {
      if (isPayload(payload)) handlerRef.current.onKotStatus?.(payload)
    })
    socket.on('table:statusChanged', (payload) => {
      if (isPayload(payload)) handlerRef.current.onTableStatus?.(payload)
    })
    socket.on('reservation:created', (reservation) => {
      if (isPayload(reservation)) handlerRef.current.onReservation?.(reservation)
    })
    socket.on('reservation:cancelled', (reservation) => {
      if (isPayload(reservation)) handlerRef.current.onReservationCancelled?.(reservation)
    })
    socket.on('reservation:statusChanged', (reservation) => {
      if (isPayload(reservation)) handlerRef.current.onReservationStatus?.(reservation)
    })
    socket.on('inventory:lowStock', (item) => {
      if (isPayload(item)) handlerRef.current.onLowStock?.(item)
    })
    socket.on('orderRequest:new', (request) => {
      if (isPayload(request)) handlerRef.current.onOrderRequestNew?.(request)
    })
    socket.on('orderRequest:updated', (request) => {
      if (isPayload(request)) handlerRef.current.onOrderRequest?.(request)
    })
    return () => {
      socket.removeAllListeners()
      socket.disconnect()
      if (socketRef.current === socket) socketRef.current = null
    }
  }, [authenticated, userKey, allowGuest])
  useEffect(() => {
    if (allowGuest && requestId && requestToken && socketRef.current?.connected) {
      socketRef.current.emit('orderRequest:subscribe', requestId, requestToken)
    }
  }, [allowGuest, requestId, requestToken])
}
