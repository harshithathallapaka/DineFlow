const VALID_ROLES = ['admin', 'waiter', 'kitchen', 'customer']
const STAFF_ROLES = ['admin', 'waiter', 'kitchen']

const TAB_TOKEN_KEY = 'dineflow_tab_token'
const TAB_USER_KEY = 'dineflow_tab_user'

const CUSTOMER_TOKEN_KEY = 'dineflow_customer_token'
const CUSTOMER_USER_KEY = 'dineflow_customer_user'

const STAFF_TOKEN_KEY = 'dineflow_staff_token'
const STAFF_USER_KEY = 'dineflow_staff_user'

const LEGACY_TOKEN_KEY = 'dineflow_token'
const LEGACY_USER_KEY = 'dineflow_user'

const isStaffRole = (role) => STAFF_ROLES.includes(String(role || '').toLowerCase())
const isValidRole = (role) => VALID_ROLES.includes(String(role || '').toLowerCase())

function decodeJwtPayload(token) {
  if (!token || token === 'mock-session-token') return null
  try {
    const parts = String(token).split('.')
    if (parts.length !== 3) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const json = atob(padded)
    return JSON.parse(json)
  } catch {
    return null
  }
}

function isTokenConsistentWithUser(token, user) {
  if (!token || !user || !isValidRole(user.role)) return false
  if (token === 'mock-session-token') return true
  const payload = decodeJwtPayload(token)
  if (!payload || !isValidRole(payload.role)) return false
  if (payload.exp && payload.exp * 1000 <= Date.now()) return false
  if (String(payload.role).toLowerCase() !== String(user.role).toLowerCase()) return false
  const userId = user.id || user._id
  if (userId && payload.sub && String(payload.sub) !== String(userId)) return false
  return true
}

function safeParse(storage, key) {
  try {
    const raw = storage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

function purgeKeys(storage, keys) {
  keys.forEach((k) => {
    try { storage.removeItem(k) } catch { /* ignore */ }
  })
}

export function getRoutePortal(pathname = typeof window !== 'undefined' ? window.location.pathname : '/') {
  const path = String(pathname || '/').toLowerCase()
  if (path.startsWith('/admin') || path.startsWith('/waiter') || path.startsWith('/kitchen')) return 'staff'
  if (path === '/register') return 'register'
  if (path === '/login') return 'login'
  return 'customer'
}

export function readAuthSession(pathname) {
  if (typeof window === 'undefined') return { token: null, user: null }
  const portal = getRoutePortal(pathname)

  // Clean up legacy shared keys that mixed admin/customer sessions across tabs
  purgeKeys(localStorage, [LEGACY_TOKEN_KEY, LEGACY_USER_KEY])

  // 1. Tab-scoped session takes precedence so multi-tab Admin & Customer tests never cross-contaminate
  const tabToken = sessionStorage.getItem(TAB_TOKEN_KEY)
  const tabUser = safeParse(sessionStorage, TAB_USER_KEY)
  if (tabToken || tabUser) {
    if (isTokenConsistentWithUser(tabToken, tabUser)) {
      return { token: tabToken, user: tabUser }
    }
    purgeKeys(sessionStorage, [TAB_TOKEN_KEY, TAB_USER_KEY])
  }

  // 2. If a brand new tab opens /register, NEVER auto-hydrate an admin/staff session
  if (portal === 'register') {
    return { token: null, user: null }
  }

  // 3. Hydrate from the portal-matching localStorage bucket only
  if (portal === 'staff') {
    const staffToken = localStorage.getItem(STAFF_TOKEN_KEY)
    const staffUser = safeParse(localStorage, STAFF_USER_KEY)
    if (staffToken && staffUser && isStaffRole(staffUser.role) && isTokenConsistentWithUser(staffToken, staffUser)) {
      sessionStorage.setItem(TAB_TOKEN_KEY, staffToken)
      sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(staffUser))
      return { token: staffToken, user: staffUser }
    }
    purgeKeys(localStorage, [STAFF_TOKEN_KEY, STAFF_USER_KEY])
    return { token: null, user: null }
  }

  if (portal === 'customer') {
    const custToken = localStorage.getItem(CUSTOMER_TOKEN_KEY)
    const custUser = safeParse(localStorage, CUSTOMER_USER_KEY)
    if (custToken && custUser && custUser.role === 'customer' && isTokenConsistentWithUser(custToken, custUser)) {
      sessionStorage.setItem(TAB_TOKEN_KEY, custToken)
      sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(custUser))
      return { token: custToken, user: custUser }
    }
    purgeKeys(localStorage, [CUSTOMER_TOKEN_KEY, CUSTOMER_USER_KEY])
    return { token: null, user: null }
  }

  // For '/login', do not auto-switch into another portal's localStorage implicitly if no tab session exists
  return { token: null, user: null }
}

export function getAuthToken(pathname) {
  return readAuthSession(pathname).token
}

export function readStoredUser(pathname) {
  return readAuthSession(pathname).user
}

export function saveAuthSession(user, token) {
  if (typeof window === 'undefined' || !user || !isValidRole(user.role)) return
  const resolvedToken = token || sessionStorage.getItem(TAB_TOKEN_KEY)
  if (!resolvedToken) return

  const normalizedUser = { ...user, role: String(user.role).toLowerCase() }
  sessionStorage.setItem(TAB_TOKEN_KEY, resolvedToken)
  sessionStorage.setItem(TAB_USER_KEY, JSON.stringify(normalizedUser))

  if (isStaffRole(normalizedUser.role)) {
    localStorage.setItem(STAFF_TOKEN_KEY, resolvedToken)
    localStorage.setItem(STAFF_USER_KEY, JSON.stringify(normalizedUser))
  } else if (normalizedUser.role === 'customer') {
    localStorage.setItem(CUSTOMER_TOKEN_KEY, resolvedToken)
    localStorage.setItem(CUSTOMER_USER_KEY, JSON.stringify(normalizedUser))
  }

  purgeKeys(localStorage, [LEGACY_TOKEN_KEY, LEGACY_USER_KEY])
}

export function clearAuthSession(roleHint) {
  if (typeof window === 'undefined') return
  const tabUser = safeParse(sessionStorage, TAB_USER_KEY)
  const role = String(roleHint || tabUser?.role || '').toLowerCase()

  purgeKeys(sessionStorage, [TAB_TOKEN_KEY, TAB_USER_KEY])
  purgeKeys(localStorage, [LEGACY_TOKEN_KEY, LEGACY_USER_KEY])

  if (role === 'customer') {
    purgeKeys(localStorage, [CUSTOMER_TOKEN_KEY, CUSTOMER_USER_KEY])
  } else if (isStaffRole(role)) {
    purgeKeys(localStorage, [STAFF_TOKEN_KEY, STAFF_USER_KEY])
  } else {
    purgeKeys(localStorage, [CUSTOMER_TOKEN_KEY, CUSTOMER_USER_KEY, STAFF_TOKEN_KEY, STAFF_USER_KEY])
  }
}
