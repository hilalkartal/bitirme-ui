import { CTX, apiJson } from './apiClient'

const BASE = `${CTX}/users`

/** List all users (used by the user switcher). Anonymous request. */
export async function listUsers() {
  const res = await fetch(BASE)
  if (!res.ok) throw new Error(`Server error: ${res.status}`)
  const json = await res.json()
  return json.data || []
}

/** Create a new test user. Anonymous request. */
export async function createUser(username, displayName) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, displayName: displayName || username }),
  })
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.message || `Server error: ${res.status}`)
  }
  const json = await res.json()
  return json.data
}
