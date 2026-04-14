import { CTX, apiJson, apiFetch } from './apiClient'

const BASE = `${CTX}/albums`

export async function listAlbums() {
  return apiJson(BASE)
}

export async function getAlbum(albumId) {
  return apiJson(`${BASE}/${albumId}`)
}

export async function createAlbum({ name, description, albumType = 'PRIVATE' }) {
  return apiJson(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, albumType }),
  })
}

export async function renameAlbum(albumId, { name, description }) {
  return apiJson(`${BASE}/${albumId}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description }),
  })
}

export async function deleteAlbum(albumId) {
  const res = await apiFetch(`${BASE}/${albumId}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`Server error: ${res.status}`)
}

export async function addCollaborator(albumId, username) {
  return apiJson(`${BASE}/${albumId}/collaborators`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username }),
  })
}

export async function removeCollaborator(albumId, collaboratorUserId) {
  const res = await apiFetch(`${BASE}/${albumId}/collaborators/${collaboratorUserId}`, {
    method: 'DELETE',
  })
  if (!res.ok) throw new Error(`Server error: ${res.status}`)
}

export async function listAlbumPhotos(albumId) {
  return apiJson(`${BASE}/${albumId}/photos`)
}

export async function addPhotoToAlbum(albumId, photoId) {
  return apiJson(`${BASE}/${albumId}/photos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photoId }),
  })
}

export async function removePhotoFromAlbum(albumId, albumPhotoId) {
  const res = await apiFetch(`${BASE}/${albumId}/photos/${albumPhotoId}`, { method: 'DELETE' })
  if (!res.ok) throw new Error(`Server error: ${res.status}`)
}
