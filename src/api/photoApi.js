// All requests are proxied by Vite: /bitirme/** → http://localhost:8081/bitirme/**
const CTX  = import.meta.env.VITE_API_CONTEXT || '/bitirme'
const BASE = `${CTX}/photos`

// ─── Error helpers ─────────────────────────────────────────────────────────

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

// ─── Photos ────────────────────────────────────────────────────────────────

export async function fetchAllPhotos(page = 0, size = 50) {
  try {
    const res = await fetch(`${BASE}?page=${page}&size=${size}`)
    if (!res.ok) throw new Error(`Server error: ${res.status} ${res.statusText}`)
    const json = await res.json()
    return json.data
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

export async function fetchPhotoById(id) {
  try {
    const res = await fetch(`${BASE}/${id}`)
    if (!res.ok) throw new Error(`Server error: ${res.status}`)
    const json = await res.json()
    return json.data
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

export async function uploadPhoto(file) {
  try {
    const formData = new FormData()
    formData.append('file', file)
    const res = await fetch(`${BASE}/upload`, { method: 'POST', body: formData })
    if (!res.ok) throw new Error(`Upload failed: ${res.status}`)
    return res.json()
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

/** Search existing tags by partial name across all types (min 2 chars). */
export async function searchTags(q) {
  if (!q || q.length < 2) return []
  try {
    const res = await fetch(`${CTX}/tags/search?q=${encodeURIComponent(q)}`)
    if (!res.ok) return []
    const json = await res.json()
    return json.data || []
  } catch {
    return []
  }
}

/** Add a manual tag. tagType: 'FACE' | 'PLACE' | 'CAMERA' | 'CUSTOM' */
export async function addTag(photoId, name, tagType = 'CUSTOM') {
  try {
    const res = await fetch(`${BASE}/${photoId}/tags`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, tagType }),
    })
    if (!res.ok) throw new Error(`Server error: ${res.status}`)
    const json = await res.json()
    return json.data
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

/**
 * Rename a tag globally (all photos sharing it see the new name).
 * tagId is the tag entity ID (pt.tag.id), not the photo_tag id.
 */
export async function renameTag(tagId, newName) {
  try {
    const res = await fetch(`${CTX}/tags/${tagId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName }),
    })
    if (!res.ok) {
      const json = await res.json().catch(() => ({}))
      throw new Error(json.message || `Server error: ${res.status}`)
    }
    const json = await res.json()
    return json.data   // TagDTO { id, name, tagType, source }
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

/** Remove a manual tag by its PhotoTag id */
export async function removeTag(photoId, photoTagId) {
  try {
    const res = await fetch(`${BASE}/${photoId}/tags/${photoTagId}`, { method: 'DELETE' })
    if (!res.ok) throw new Error(`Server error: ${res.status}`)
    const json = await res.json()
    return json.data
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

export async function deletePhoto(id) {
  try {
    const res = await fetch(`${BASE}/${id}`, { method: 'DELETE' })
    if (!res.ok) throw new Error(`Server error: ${res.status}`)
    return res.json()
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

/**
 * request shape:
 * {
 *   fileName?: string,
 *   exifData?: { cameraMake, cameraModel, iso, aperture, exposureTime, focalLength, dateTaken, orientation },
 *   gpsData?:  { latitude, longitude, altitude }
 * }
 */
export async function updatePhoto(id, request) {
  try {
    const res = await fetch(`${BASE}/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
    })
    if (!res.ok) throw new Error(`Server error: ${res.status}`)
    const json = await res.json()
    return json.data
  } catch (err) {
    if (isConnectionRefused(err)) throw connectionError()
    throw err
  }
}

// ─── Image URL ─────────────────────────────────────────────────────────────

/**
 * The backend stores filePath as an absolute OS path, e.g.:
 *   C:\Users\Lenovo\...\uploads\abc-123.jpg   (Windows)
 *   /home/user/.../uploads/abc-123.jpg         (Linux)
 *
 * The backend now serves GET /bitirme/uploads/{filename}
 * so we just need to extract the bare filename.
 */
export function getImageUrl(filePath) {
  if (!filePath) return null
  // Extract filename from any absolute path (handles both / and \)
  const filename = filePath.split(/[\\/]/).pop()
  const ctx = import.meta.env.VITE_API_CONTEXT || '/bitirme'
  return `${ctx}/uploads/${filename}`
}
