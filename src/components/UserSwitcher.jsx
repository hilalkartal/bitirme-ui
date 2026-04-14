import { useEffect, useRef, useState } from 'react'
import { listUsers, createUser } from '../api/userApi'
import { getCurrentUserId, setCurrentUserId } from '../api/apiClient'

/**
 * Dropdown for switching between test users. There is no real auth yet —
 * this writes the selected user id into localStorage so apiClient can
 * attach it as the X-User-Id header on every request.
 */
export default function UserSwitcher() {
  const [users, setUsers] = useState([])
  const [currentId, setCurrentIdState] = useState(getCurrentUserId())
  const [open, setOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [newUsername, setNewUsername] = useState('')
  const [newDisplayName, setNewDisplayName] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const rootRef = useRef(null)

  const loadUsers = async () => {
    try {
      setLoading(true)
      const data = await listUsers()
      setUsers(data)
      // Auto-select first user if none chosen yet
      if (data.length > 0 && getCurrentUserId() == null) {
        setCurrentUserId(data[0].id)
        setCurrentIdState(data[0].id)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadUsers()
  }, [])

  // Close on outside click
  useEffect(() => {
    const onClick = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false)
        setCreating(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  const pick = (id) => {
    setCurrentUserId(id)
    setCurrentIdState(id)
    setOpen(false)
  }

  const submitCreate = async (e) => {
    e.preventDefault()
    if (!newUsername.trim()) return
    setError(null)
    try {
      const u = await createUser(newUsername.trim(), newDisplayName.trim() || undefined)
      setUsers((prev) => [...prev, u])
      setCurrentUserId(u.id)
      setCurrentIdState(u.id)
      setNewUsername('')
      setNewDisplayName('')
      setCreating(false)
      setOpen(false)
    } catch (e) {
      setError(e.message)
    }
  }

  const current = users.find((u) => u.id === currentId)

  return (
    <div ref={rootRef} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-slate-100 transition-colors"
      >
        <div className="w-8 h-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center font-semibold text-sm">
          {current ? (current.displayName || current.username).charAt(0).toUpperCase() : '?'}
        </div>
        <div className="flex-1 text-left min-w-0">
          <p className="text-sm font-semibold text-slate-800 truncate">
            {current ? current.displayName || current.username : loading ? 'Loading…' : 'No user'}
          </p>
          {current && (
            <p className="text-xs text-slate-400 truncate">@{current.username}</p>
          )}
        </div>
        <svg className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
          fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {open && (
        <div className="absolute bottom-full left-0 right-0 mb-2 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-50 max-h-80 overflow-y-auto">
          {!creating && (
            <>
              <div className="py-1">
                {users.map((u) => (
                  <button
                    key={u.id}
                    onClick={() => pick(u.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm text-left hover:bg-slate-50 ${
                      u.id === currentId ? 'bg-primary-50' : ''
                    }`}
                  >
                    <div className="w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center font-semibold text-xs">
                      {(u.displayName || u.username).charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-slate-800 truncate">{u.displayName || u.username}</p>
                      <p className="text-xs text-slate-400 truncate">@{u.username}</p>
                    </div>
                    {u.id === currentId && (
                      <svg className="w-4 h-4 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                ))}
                {users.length === 0 && !loading && (
                  <p className="px-3 py-3 text-sm text-slate-400">No users yet</p>
                )}
              </div>
              <button
                onClick={() => { setCreating(true); setError(null) }}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-sm font-medium text-primary-700 border-t border-slate-100 hover:bg-primary-50"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                New test user
              </button>
            </>
          )}

          {creating && (
            <form onSubmit={submitCreate} className="p-3 space-y-2">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Create user</p>
              <input
                autoFocus
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="username"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200"
              />
              <input
                value={newDisplayName}
                onChange={(e) => setNewDisplayName(e.target.value)}
                placeholder="Display name (optional)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200"
              />
              {error && <p className="text-xs text-red-600">{error}</p>}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => { setCreating(false); setError(null) }}
                  className="flex-1 px-3 py-1.5 text-sm text-slate-600 rounded-lg hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newUsername.trim()}
                  className="flex-1 px-3 py-1.5 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
                >
                  Create
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
