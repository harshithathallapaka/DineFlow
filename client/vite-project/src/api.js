import axios from 'axios'
import toast from 'react-hot-toast'
import { clearAuthSession, getAuthToken } from './utils/authSession'
import { useAuthStore } from './store/authStore'

export const useMock = import.meta.env.VITE_USE_MOCK !== 'false'
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' }
})

api.interceptors.request.use((config) => {
  const token = getAuthToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response) => {
    if (!response.config.preserveEnvelope && response.data?.success === true && Object.hasOwn(response.data, 'data')) {
      response.data = response.data.data
    }
    return response
  },
  (error) => {
    const message = error.response?.data?.message
    if (message) error.message = message
    console.error('API request failed:', error)
    const token = getAuthToken()
    const invalidToken = /invalid|expired|inactive|mismatch/i.test(message || '')
    const hasFieldErrors = Array.isArray(error.response?.data?.errors) && error.response.data.errors.length > 0
    if (error.response?.status === 401 && token && invalidToken && !error.config?.url?.includes('/auth/login')) {
      const currentRole = useAuthStore.getState().user?.role
      clearAuthSession(currentRole)
      useAuthStore.getState().clearUser()
      if (window.location.pathname !== '/login') window.location.assign('/login')
    } else if (!error.response && error.code !== 'ERR_CANCELED') {
      if (!error.config?.suppressToast) {
        toast.error('Cannot connect to the server. Please make sure the backend is running on port 5000.')
      }
    } else if (error.response && !error.config?.suppressToast && !hasFieldErrors) {
      toast.error(message || 'Something went wrong. Please try again.')
    }
    return Promise.reject(error)
  }
)

export const endpoints = {
  health: () => api.get('/health', { suppressToast: true }),
  register: (payload) => api.post('/auth/register', payload),
  login: (credentials) => api.post('/auth/login', credentials),
  me: () => api.get('/auth/me', { suppressToast: true }),
  updateProfile: (payload) => api.patch('/auth/me', payload),
  customer: {
    orders: () => api.get('/customer/orders'),
    order: (id) => api.get(`/customer/orders/${id}`),
    reservations: () => api.get('/customer/reservations'),
    cancelReservation: (id) => api.delete(`/customer/reservations/${id}`)
  },
  menu: {
    list: (params) => api.get('/menu', { params }),
    create: (data) => api.post('/menu', data),
    update: (id, data) => api.put(`/menu/${id}`, data),
    availability: (id, isAvailable) => api.patch(`/menu/${id}/availability`, { isAvailable }),
    remove: (id) => api.delete(`/menu/${id}`)
  },
  categories: {
    list: () => api.get('/categories'),
    create: (data) => api.post('/categories', data),
    update: (id, data) => api.put(`/categories/${id}`, data),
    remove: (id) => api.delete(`/categories/${id}`)
  },
  tables: {
    list: (params) => api.get('/tables', { params }),
    publicList: () => api.get('/tables/public', { suppressToast: true }),
    public: (id) => api.get(`/tables/${id}/public`),
    create: (data) => api.post('/tables', data),
    update: (id, data) => api.put(`/tables/${id}`, data),
    remove: (id) => api.delete(`/tables/${id}`),
    qr: (id) => api.get(`/tables/${id}/qr`),
    setStatus: (id, status) => api.patch(`/tables/${id}/status`, { status }),
    seat: (id, data) => api.post(`/tables/${id}/seat`, data)
  },
  reservations: {
    list: (params) => api.get('/reservations', { params, preserveEnvelope: true }),
    availability: (params) => api.get('/reservations/availability', { params, suppressToast: true }),
    create: (data) => api.post('/reservations', data, { suppressToast: true }),
    byCode: (code) => api.get(`/reservations/code/${encodeURIComponent(code)}`),
    cancel: (code) => api.delete(`/reservations/code/${encodeURIComponent(code)}`),
    updateStatus: (id, status) => api.patch(`/reservations/${id}/status`, { status })
  },
  orders: {
    list: (params) => api.get('/orders', { params }),
    get: (id) => api.get(`/orders/${id}`),
    create: (data) => api.post('/orders', data),
    addItems: (id, data) => api.put(`/orders/${id}/items`, data)
  },
  orderRequests: {
    list: (params) => api.get('/order-requests', { params }),
    create: (data) => api.post('/order-requests', data, { suppressToast: true }),
    accept: (id) => api.patch(`/order-requests/${id}/accept`),
    reject: (id, reason = '') => api.patch(`/order-requests/${id}/reject`, { reason })
  },
  kots: {
    list: (params) => api.get('/kots', { params }),
    updateStatus: (id, status) => api.put(`/kots/${id}/status`, { status })
  },
  bills: {
    config: () => api.get('/bills/config', { suppressToast: true }),
    create: (data) => api.post('/bills', data),
    get: (id) => api.get(`/bills/${id}`)
  },
  payments: (data) => api.post('/payments', data),
  inventory: {
    list: (params) => api.get('/inventory', { params }),
    create: (data) => api.post('/inventory', data),
    update: (id, data) => api.put(`/inventory/${id}`, data),
    remove: (id) => api.delete(`/inventory/${id}`),
    movements: (params) => api.get('/inventory/movements', { params }),
    recordMovement: (data) => api.post('/inventory/movements', data)
  },
  staff: {
    list: (params) => api.get('/staff', { params }),
    create: (data) => api.post('/staff', data),
    update: (id, data) => api.put(`/staff/${id}`, data),
    setActive: (id, isActive) => api.patch(`/staff/${id}/active`, { isActive }),
    remove: (id) => api.delete(`/staff/${id}`)
  },
  reports: {
    summary: (params) => api.get('/reports/summary', { params }),
    salesByDay: (params) => api.get('/reports/sales-by-day', { params }),
    topItems: (params) => api.get('/reports/top-items', { params }),
    paymentSplit: (params) => api.get('/reports/payment-split', { params }),
    gst: (params) => api.get('/reports/gst', { params })
  }
}
