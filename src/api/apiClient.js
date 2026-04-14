// Central fetch wrapper that automatically injects the X-User-Id header
// from localStorage. There is no real auth yet — the user switcher in
// the navbar writes the current user id into localStorage under this key.

export const USER_ID_STORAGE_KEY = 'bitirme.currentUserId'
export const CTX = import.meta.env.VITE_API_CONTEXT || '/bitirme'

export function getCurrentUserId() {
  const raw = localStorage.getItem(USER_ID_STORAGE_KEY)
  if (!raw) return null
  const n = Number(raw)
  return Number.isFinite(n) ? n : null
}

export function setCurrentUserId(id) {
  if (id == null) {
    localStorage.removeItem(USER_ID_STORAGE_KEY)
  } else {
    localStorage.setItem(USER_ID_STORAGE_KEY, String(id))
  }
  // Broadcast so any listening component can re-fetch data
  window.dispatchEvent(new CustomEvent('bitirme:userChanged', { detail: id }))
}

function isConnectionRefused(err) {
  return (
    err instanceof TypeError &&
    (err.message.includes('Failed to fetch') ||
      err.message.includes('NetworkError') ||
      err.message.includes('ECONNREFUSED'))
  )
}

function connectionError() {
  const url = import.meta.env.VITE_API_BASE_URL || 'localhost:8081'
  const e = new Error(
    `Cannot connect to the backend (${url}). Make sure the Spring Boot server is running.`
  )
  e.isConnectionError = true
  return e
}

/**
 * Wrapped fetch that adds X-User-Id header automatically.
 * Use this for all API calls except anonymous ones (e.g. user list/create).
 */
export async function apiFetch(url, options = {}) {
  const userId = getCurrentUserId()
  const headers = new Headers(options.headers || {})
  if (userId != null && !headers.has('X-User-Id')) {
    headers.set('X-User-Id', String(userId))
  }
  try {
    const res = await fetch(url, { ...options, headers })
    return res
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

/** Helper for JSON endpoints: parses response and throws on non-2xx. */
export async function apiJson(url, options = {}) {
  const res = await apiFetch(url, options)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.message || `Server error: ${res.status}`)
  }
  const json = await res.json().catch(() => ({}))
  return json.data
}
