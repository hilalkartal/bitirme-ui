import { CTX, apiFetch, apiJson } from './apiClient'

const BASE = `${CTX}/photos`

// ─── Photos ────────────────────────────────────────────────────────────────

export async function fetchAllPhotos(page = 0, size = 50) {
  return apiJson(`${BASE}?page=${page}&size=${size}`)
}

export async function fetchPhotoById(id) {
  return apiJson(`${BASE}/${id}`)
}

export async function uploadPhoto(file) {
  const formData = new FormData()
  formData.append('file', file)
  const res = await apiFetch(`${BASE}/upload`, { method: 'POST', body: formData })
  if (!res.ok) throw new Error(`Upload failed: ${res.status}`)
  return res.json()
}

/**
 * Copy a photo from someone else's album into the caller's own gallery.
 * The file is not duplicated on disk — only DB rows are created.
 * Any tags the caller already added to the source photo travel to the copy.
 */
export async function copyPhoto(photoId) {
  return apiJson(`${BASE}/${photoId}/copy`, { method: 'POST' })
}

/** Search existing tags by partial name across all types (min 2 chars). */
export async function searchTags(q) {
  if (!q || q.length < 2) return []
  try {
    const res = await apiFetch(`${CTX}/tags/search?q=${encodeURIComponent(q)}`)
    if (!res.ok) return []
    const json = await res.json()
    return json.data || []
  } catch {
    return []
  }
}

/** Add a manual tag. tagType: 'FACE' | 'PLACE' | 'CAMERA' | 'CUSTOM' */
export async function addTag(photoId, name, tagType = 'CUSTOM') {
  return apiJson(`${BASE}/${photoId}/tags`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, tagType }),
  })
}

/**
 * Rename a tag globally (all photos sharing it see the new name).
 * tagId is the tag entity ID (pt.tag.id), not the photo_tag id.
 */
export async function renameTag(tagId, newName) {
  return apiJson(`${CTX}/tags/${tagId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName }),
  })
}

/** Remove a tag by its PhotoTag id */
export async function removeTag(photoId, photoTagId) {
  return apiJson(`${BASE}/${photoId}/tags/${photoTagId}`, { method: 'DELETE' })
}

/**
 * Sends the photo to Google Vision Landmark Detection via the backend.
 * Returns an array of { name, latitude, longitude, score } candidates.
 */
export async function detectLocation(photoId) {
  return apiJson(`${BASE}/${photoId}/detect-location`, { method: 'POST' })
}

export async function deletePhoto(id) {
  const res = await apiFetch(`${BASE}/${id}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`Server error: ${res.status}`)
  return res.json().catch(() => ({}))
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
  return apiJson(`${BASE}/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  })
}

// ─── Image URL ─────────────────────────────────────────────────────────────

/**
 * The backend stores filePath as an absolute OS path. The backend serves
 * GET /bitirme/uploads/{filename}, so we just need the bare filename.
 */
export function getImageUrl(filePath) {
  if (!filePath) return null
  const filename = filePath.split(/[\\/]/).pop()
  return `${CTX}/uploads/${filename}`
}
