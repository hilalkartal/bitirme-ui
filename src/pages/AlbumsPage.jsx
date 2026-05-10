import { useEffect, useState, useCallback, useMemo } from 'react'
import {
  listAlbums,
  createAlbum,
  getAlbum,
  deleteAlbum,
  addCollaborator,
  removeCollaborator,
  listAlbumPhotos,
  addPhotoToAlbum,
  removePhotoFromAlbum,
} from '../api/albumApi'
import { fetchAllPhotos, getImageUrl, copyPhoto } from '../api/photoApi'
import { getCurrentUserId } from '../api/apiClient'
import PhotoModal from '../components/PhotoModal'
import BackendOffline from '../components/BackendOffline'

/**
 * Albums page — real album entities from the backend.
 * Supports creating albums, opening them, managing collaborators,
 * and adding/removing photos.
 */
export default function AlbumsPage() {
  const [albums, setAlbums] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [openAlbumId, setOpenAlbumId] = useState(null)
  const [openAlbum, setOpenAlbum] = useState(null)
  const [albumPhotos, setAlbumPhotos] = useState([])
  const [selectedPhoto, setSelectedPhoto] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [showAddPhotos, setShowAddPhotos] = useState(false)
  const [showAddCollab, setShowAddCollab] = useState(false)
  const [collabUsername, setCollabUsername] = useState('')
  const [tagSearch, setTagSearch] = useState('')
  // Remove-collaborator confirmation modal
  const [kickTarget, setKickTarget] = useState(null) // { id, displayName, username, photoCount, photos }
  const [kickAction, setKickAction] = useState(null) // 'delete' | 'copy'
  const [actionError, setActionError] = useState(null)
  const [allPhotos, setAllPhotos] = useState([])
  const [openYearAlbum, setOpenYearAlbum] = useState(null) // { year, photos } | null

  const currentUserId = getCurrentUserId()

  const loadAlbums = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await listAlbums()
      setAlbums(data || [])
    } catch (e) {
      setError(e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAlbums() }, [loadAlbums])

  // Load all photos for year-based virtual albums
  useEffect(() => {
    fetchAllPhotos(0, 1000).then((data) => setAllPhotos(data?.content || [])).catch(() => {})
  }, [])

  // Reload when user switches
  useEffect(() => {
    const handler = () => {
      setOpenAlbumId(null)
      setOpenAlbum(null)
      setOpenYearAlbum(null)
      loadAlbums()
      fetchAllPhotos(0, 1000).then((data) => setAllPhotos(data?.content || [])).catch(() => {})
    }
    window.addEventListener('bitirme:userChanged', handler)
    return () => window.removeEventListener('bitirme:userChanged', handler)
  }, [loadAlbums])

  // Group photos by year (newest year first)
  const yearAlbums = useMemo(() => {
    const map = {}
    for (const p of allPhotos) {
      const d = p.exifData?.dateTaken || p.createdAt
      if (!d) continue
      const year = new Date(d).getFullYear()
      if (!map[year]) map[year] = []
      map[year].push(p)
    }
    return Object.entries(map)
      .sort(([a], [b]) => Number(b) - Number(a))
      .map(([year, photos]) => ({ year: Number(year), photos }))
  }, [allPhotos])

  const loadAlbumDetail = useCallback(async (id) => {
    try {
      const [album, photos] = await Promise.all([getAlbum(id), listAlbumPhotos(id)])
      setOpenAlbum(album)
      setAlbumPhotos(photos || [])
    } catch (e) {
      setActionError(e.message)
    }
  }, [])

  useEffect(() => {
    if (openAlbumId) loadAlbumDetail(openAlbumId)
    else { setOpenAlbum(null); setAlbumPhotos([]) }
  }, [openAlbumId, loadAlbumDetail])

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!newName.trim()) return
    try {
      const a = await createAlbum({ name: newName.trim(), description: newDescription.trim() || null })
      setAlbums((prev) => [a, ...prev])
      setNewName(''); setNewDescription(''); setShowCreate(false)
    } catch (err) {
      setActionError(err.message)
    }
  }

  const handleDeleteAlbum = async () => {
    if (!openAlbum) return
    if (!confirm(`Delete album "${openAlbum.name}"? This won't delete the photos.`)) return
    try {
      await deleteAlbum(openAlbum.id)
      setOpenAlbumId(null)
      await loadAlbums()
    } catch (err) {
      setActionError(err.message)
    }
  }

  const handleAddCollab = async (e) => {
    e.preventDefault()
    if (!collabUsername.trim() || !openAlbum) return
    try {
      await addCollaborator(openAlbum.id, collabUsername.trim())
      setCollabUsername('')
      setShowAddCollab(false)
      await loadAlbumDetail(openAlbum.id)
      await loadAlbums()
    } catch (err) {
      setActionError(err.message)
    }
  }

  const handleRemoveCollabClick = (collab) => {
    if (!openAlbum) return
    // Find photos this collaborator added
    const theirPhotos = albumPhotos.filter((ap) => ap.addedBy?.id === collab.id)
    if (theirPhotos.length > 0) {
      // Show warning modal with choices
      setKickTarget({ ...collab, photoCount: theirPhotos.length, photos: theirPhotos })
    } else {
      // No photos — just confirm and remove
      if (!confirm(`Remove ${collab.displayName || collab.username} from this album?`)) return
      doRemoveCollab(collab.id, null, [])
    }
  }

  const doRemoveCollab = async (targetUserId, action, theirPhotos) => {
    setKickTarget(null)
    try {
      if (action === 'copy') {
        // Copy each of their photos to the current user's gallery, then replace in album
        for (const ap of theirPhotos) {
          const newPhoto = await copyPhoto(ap.photo.id)
          // Add the copy to the album (as current user)
          const newAp = await addPhotoToAlbum(openAlbum.id, newPhoto.id)
          // Remove the original album_photo entry (now allowed for album owner)
          await removePhotoFromAlbum(openAlbum.id, ap.id)
          // Reflect immediately in local state
          setAlbumPhotos((prev) => [
            ...prev.filter((p) => p.id !== ap.id),
            newAp,
          ])
        }
      } else if (action === 'delete') {
        // Remove all their photos from the album (album owner is now allowed)
        for (const ap of theirPhotos) {
          await removePhotoFromAlbum(openAlbum.id, ap.id)
          setAlbumPhotos((prev) => prev.filter((p) => p.id !== ap.id))
        }
      }

      await removeCollaborator(openAlbum.id, targetUserId)

      if (targetUserId === currentUserId) {
        setOpenAlbumId(null)
        await loadAlbums()
      } else {
        await loadAlbumDetail(openAlbum.id)
        await loadAlbums()
      }
    } catch (err) {
      setActionError(err.message)
    }
  }

  const handleRemovePhoto = async (albumPhotoId) => {
    if (!openAlbum) return
    if (!confirm('Remove this photo from the album?')) return
    try {
      await removePhotoFromAlbum(openAlbum.id, albumPhotoId)
      setAlbumPhotos((prev) => prev.filter((ap) => ap.id !== albumPhotoId))
    } catch (err) {
      setActionError(err.message)
    }
  }

  if (loading) return (
    <div className="flex-1 flex items-center justify-center">
      <svg className="w-8 h-8 animate-spin text-primary-500" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
      </svg>
    </div>
  )

  if (error) return (
    <div className="flex-1 flex flex-col">
      {error.isConnectionError
        ? <BackendOffline onRetry={loadAlbums} />
        : <div className="flex-1 flex items-center justify-center"><p className="text-slate-500">{error.message}</p></div>
      }
    </div>
  )

  const isOwner = openAlbum && openAlbum.owner?.id === currentUserId
  // collaborators is List<UserDTO> — each item IS the user directly (no nested .user)
  const amCollaborator = openAlbum && openAlbum.collaborators?.some((c) => c.id === currentUserId)

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-8 py-5 border-b border-slate-200 bg-white flex items-center gap-4">
        {(openAlbum || openYearAlbum) && (
          <button
            onClick={() => { setOpenAlbumId(null); setOpenYearAlbum(null) }}
            className="text-slate-400 hover:text-slate-600 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div className="flex-1 min-w-0">
          <h1 className="text-xl font-bold text-slate-800 truncate">
            {openYearAlbum
              ? String(openYearAlbum.year)
              : openAlbum ? openAlbum.name : 'Albums'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5 truncate">
            {openYearAlbum
              ? `${openYearAlbum.photos.length} photo${openYearAlbum.photos.length !== 1 ? 's' : ''} · Year album`
              : openAlbum
              ? `${albumPhotos.length} photo${albumPhotos.length !== 1 ? 's' : ''} · ${openAlbum.albumType === 'COLLABORATIVE' ? 'Collaborative' : 'Private'}${openAlbum.owner ? ` · by @${openAlbum.owner.username}` : ''}`
              : `${albums.length} album${albums.length !== 1 ? 's' : ''}${yearAlbums.length > 0 ? ` · ${yearAlbums.length} year${yearAlbums.length !== 1 ? 's' : ''}` : ''}`}
          </p>
        </div>
        {!openAlbum && !openYearAlbum && (
          <button
            onClick={() => setShowCreate(true)}
            className="px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 flex items-center gap-2"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New album
          </button>
        )}
        {openAlbum && isOwner && (
          <button
            onClick={handleDeleteAlbum}
            className="px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg"
          >
            Delete
          </button>
        )}
      </div>

      {actionError && (
        <div className="px-8 py-2 bg-red-50 border-b border-red-100 flex items-center justify-between">
          <p className="text-sm text-red-700">{actionError}</p>
          <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-700">×</button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-8">
        {/* ALBUM LIST VIEW */}
        {!openAlbum && !openYearAlbum && (
          <div className="space-y-8">
            {/* Year-based virtual albums */}
            {yearAlbums.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">By Year</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                  {yearAlbums.map(({ year, photos }) => {
                    const covers = photos.slice(0, 4)
                    return (
                      <button
                        key={year}
                        onClick={() => setOpenYearAlbum({ year, photos })}
                        className="text-left group bg-white rounded-2xl overflow-hidden border border-indigo-100 shadow-sm hover:shadow-md transition-all"
                      >
                        <div className="aspect-video bg-slate-100 grid grid-cols-2 gap-0.5 overflow-hidden">
                          {covers.length > 0 ? covers.map((photo, i) => {
                            const url = getImageUrl(photo.filePath)
                            return (
                              <div key={i} className="overflow-hidden bg-slate-200">
                                {url
                                  ? <img src={url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                                  : <div className="w-full h-full" />}
                              </div>
                            )
                          }) : (
                            <div className="col-span-2 flex items-center justify-center">
                              <svg className="w-12 h-12 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                            </div>
                          )}
                        </div>
                        <div className="px-4 py-3 flex items-center gap-2">
                          <svg className="w-4 h-4 text-indigo-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-700 text-sm">{year}</p>
                            <p className="text-xs text-slate-400">{photos.length} photo{photos.length !== 1 ? 's' : ''}</p>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* User-created albums */}
            <div>
              {yearAlbums.length > 0 && (
                <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">My Albums</h2>
              )}
              {albums.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 gap-3">
                  <svg className="w-16 h-16 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                      d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                  </svg>
                  <p className="text-slate-500 font-medium">No albums yet</p>
                  <p className="text-sm text-slate-400">Create one to organize your photos</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
                  {albums.map((album) => {
                    const covers = (album.coverPhotos || []).slice(0, 4)
                    const mine = album.owner?.id === currentUserId
                    return (
                      <button
                        key={album.id}
                        onClick={() => setOpenAlbumId(album.id)}
                        className="text-left group bg-white rounded-2xl overflow-hidden border border-slate-100 shadow-sm hover:shadow-md transition-all"
                      >
                        <div className="aspect-video bg-slate-100 grid grid-cols-2 gap-0.5 overflow-hidden">
                          {covers.length > 0 ? (
                            covers.map((photo, i) => {
                              const url = getImageUrl(photo.filePath)
                              return (
                                <div key={i} className="overflow-hidden bg-slate-200">
                                  {url ? (
                                    <img src={url} alt="" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                                  ) : (
                                    <div className="w-full h-full" />
                                  )}
                                </div>
                              )
                            })
                          ) : (
                            <div className="col-span-2 flex items-center justify-center">
                              <svg className="w-12 h-12 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                                  d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                              </svg>
                            </div>
                          )}
                        </div>
                        <div className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-slate-700 text-sm truncate flex-1">{album.name}</p>
                            {album.albumType === 'COLLABORATIVE' && (
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary-50 text-primary-700 font-medium">
                                Shared
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-400 mt-0.5 truncate">
                            {album.photoCount ?? 0} photo{(album.photoCount ?? 0) !== 1 ? 's' : ''}
                            {!mine && album.owner && ` · by @${album.owner.username}`}
                          </p>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* YEAR ALBUM DETAIL VIEW */}
        {openYearAlbum && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {[...openYearAlbum.photos]
              .sort((a, b) => {
                const da = new Date(a.exifData?.dateTaken || a.createdAt || 0).getTime()
                const db = new Date(b.exifData?.dateTaken || b.createdAt || 0).getTime()
                return db - da
              })
              .map((photo) => {
                const url = getImageUrl(photo.filePath)
                return (
                  <div
                    key={photo.id}
                    className="relative aspect-square bg-slate-100 rounded-xl overflow-hidden group border border-slate-100 cursor-pointer"
                    onClick={() => setSelectedPhoto(photo)}
                  >
                    {url ? (
                      <img src={url} alt={photo.fileName} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <svg className="w-10 h-10 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </div>
                    )}
                    <div className="absolute bottom-0 left-0 right-0 bg-black/40 px-2 py-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <p className="text-[10px] text-white truncate">{photo.fileName}</p>
                    </div>
                  </div>
                )
              })}
          </div>
        )}

        {/* ALBUM DETAIL VIEW */}
        {openAlbum && (
          <div className="space-y-6">
            {/* Description + collaborators bar */}
            <div className="bg-white rounded-2xl border border-slate-100 p-5 space-y-4">
              {openAlbum.description && (
                <p className="text-sm text-slate-600">{openAlbum.description}</p>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    People
                  </p>
                  {isOwner && (
                    <button
                      onClick={() => setShowAddCollab(true)}
                      className="text-xs font-medium text-primary-700 hover:text-primary-800"
                    >
                      + Add collaborator
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {/* Owner chip */}
                  {openAlbum.owner && (
                    <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full text-sm">
                      <span className="font-medium text-slate-800">
                        {openAlbum.owner.displayName || openAlbum.owner.username}
                      </span>
                      <span className="text-xs text-slate-500">owner</span>
                    </div>
                  )}
                  {/* Collaborator chips */}
                  {(openAlbum.collaborators || []).map((c) => {
                    // c is a UserDTO directly: {id, username, displayName, ...}
                    const self = c.id === currentUserId
                    return (
                      <div key={c.id} className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full text-sm">
                        <span className="font-medium text-slate-800">
                          {c.displayName || c.username}
                          {self && <span className="text-slate-500"> (you)</span>}
                        </span>
                        {(isOwner || self) && (
                          <button
                            onClick={() => handleRemoveCollabClick(c)}
                            title={self ? 'Leave album' : 'Remove'}
                            className="text-slate-400 hover:text-red-600"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>

            {/* Toolbar: tag search + add button */}
            <div className="flex items-center gap-3">
              <div className="relative flex-1 max-w-xs">
                <svg className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  placeholder="Search by tag…"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 bg-white"
                />
                {tagSearch && (
                  <button onClick={() => setTagSearch('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">×</button>
                )}
              </div>
              {(isOwner || amCollaborator) && (
                <button
                  onClick={() => setShowAddPhotos(true)}
                  className="px-4 py-2 bg-primary-600 text-white text-sm font-medium rounded-lg hover:bg-primary-700 flex items-center gap-2 shrink-0"
                >
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add photos
                </button>
              )}
            </div>

            {/* Photo grid */}
            {(() => {
              const q = tagSearch.toLowerCase().trim()
              const visible = q
                ? albumPhotos.filter((ap) =>
                    ap.photo?.photoTags?.some((pt) =>
                      pt.tag?.name?.toLowerCase().includes(q)
                    )
                  )
                : albumPhotos

              if (visible.length === 0) {
                return (
                  <div className="flex flex-col items-center justify-center py-16 gap-2">
                    <p className="text-slate-500 font-medium">
                      {q ? `No photos with tag "${tagSearch}"` : 'No photos in this album yet'}
                    </p>
                    {q && (
                      <button onClick={() => setTagSearch('')} className="text-sm text-primary-600 hover:underline">Clear search</button>
                    )}
                  </div>
                )
              }

              return (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {visible.map((ap) => {
                    const photo = ap.photo
                    const url = getImageUrl(photo?.filePath)
                    const canRemove = ap.addedBy?.id === currentUserId || isOwner
                    const isOwned = photo?.owner?.id === currentUserId || ap.addedBy?.id === currentUserId
                    const canSaveToGallery = !isOwned
                    return (
                      <div key={ap.id} className="relative aspect-square bg-slate-100 rounded-xl overflow-hidden group border border-slate-100">
                        <div className="w-full h-full cursor-pointer" onClick={() => setSelectedPhoto(photo)}>
                          {url ? (
                            <img src={url} alt={photo.fileName} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <svg className="w-10 h-10 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                                  d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                              </svg>
                            </div>
                          )}
                        </div>

                        {/* Hover action buttons */}
                        <div className="absolute top-2 right-2 flex gap-1.5 opacity-0 group-hover:opacity-100 transition">
                          {canSaveToGallery && (
                            <SaveToGalleryButton
                              photoId={photo.id}
                              onError={(msg) => setActionError(msg)}
                            />
                          )}
                          {canRemove && (
                            <button
                              onClick={() => handleRemovePhoto(ap.id)}
                              className="w-7 h-7 bg-white/90 hover:bg-red-50 text-slate-600 hover:text-red-600 rounded-full shadow flex items-center justify-center"
                              title="Remove from album"
                            >
                              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          )}
                        </div>

                        {/* Tag chips overlay (when searching) */}
                        {q && ap.photo?.photoTags?.length > 0 && (
                          <div className="absolute bottom-0 left-0 right-0 bg-black/50 px-2 py-1 flex flex-wrap gap-1">
                            {ap.photo.photoTags.slice(0, 3).map((pt) => (
                              <span key={pt.id} className="text-[10px] text-white bg-white/20 rounded-full px-2 py-0.5">
                                {pt.tag?.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )
            })()}
          </div>
        )}
      </div>

      {/* Create album modal */}
      {showCreate && (
        <Modal onClose={() => setShowCreate(false)} title="Create album">
          <form onSubmit={handleCreate} className="space-y-3">
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Album name"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
            <textarea
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Description (optional)"
              rows={3}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={!newName.trim()} className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">Create</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Remove-collaborator warning modal */}
      {kickTarget && (
        <Modal
          onClose={() => setKickTarget(null)}
          title={`Remove ${kickTarget.displayName || kickTarget.username}?`}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              <strong>{kickTarget.displayName || kickTarget.username}</strong> has added{' '}
              <strong>{kickTarget.photoCount}</strong> photo{kickTarget.photoCount !== 1 ? 's' : ''} to this album.
              What should happen to {kickTarget.photoCount !== 1 ? 'them' : 'it'}?
            </p>
            <div className="grid grid-cols-1 gap-3">
              <button
                onClick={() => doRemoveCollab(kickTarget.id, 'copy', kickTarget.photos)}
                className="w-full px-4 py-3 text-sm text-left rounded-xl border-2 border-primary-200 bg-primary-50 hover:bg-primary-100 transition"
              >
                <p className="font-semibold text-primary-800">Copy to my gallery &amp; keep in album</p>
                <p className="text-primary-600 text-xs mt-0.5">
                  Their photos are copied into your gallery and stay in the album under your name.
                </p>
              </button>
              <button
                onClick={() => doRemoveCollab(kickTarget.id, 'delete', kickTarget.photos)}
                className="w-full px-4 py-3 text-sm text-left rounded-xl border-2 border-red-200 bg-red-50 hover:bg-red-100 transition"
              >
                <p className="font-semibold text-red-800">Remove from album</p>
                <p className="text-red-600 text-xs mt-0.5">
                  Their photos are removed from the album. This does not delete the original photos from their gallery.
                </p>
              </button>
            </div>
            <div className="flex justify-end pt-1">
              <button onClick={() => setKickTarget(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            </div>
          </div>
        </Modal>
      )}

      {/* Add collaborator modal */}
      {showAddCollab && (
        <Modal onClose={() => setShowAddCollab(false)} title="Add collaborator">
          <form onSubmit={handleAddCollab} className="space-y-3">
            <p className="text-sm text-slate-500">Enter the username of the person you want to invite.</p>
            <input
              autoFocus
              value={collabUsername}
              onChange={(e) => setCollabUsername(e.target.value)}
              placeholder="username"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200"
            />
            <div className="flex gap-2 justify-end pt-1">
              <button type="button" onClick={() => setShowAddCollab(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
              <button type="submit" disabled={!collabUsername.trim()} className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50">Add</button>
            </div>
          </form>
        </Modal>
      )}

      {/* Add photos modal */}
      {showAddPhotos && openAlbum && (
        <AddPhotosModal
          album={openAlbum}
          existingPhotoIds={new Set(albumPhotos.map((ap) => ap.photo?.id))}
          onClose={() => setShowAddPhotos(false)}
          onAdded={async () => {
            setShowAddPhotos(false)
            await loadAlbumDetail(openAlbum.id)
          }}
          onError={(msg) => setActionError(msg)}
        />
      )}

      {selectedPhoto && (
        <PhotoModal
          photo={selectedPhoto}
          onClose={() => setSelectedPhoto(null)}
          onDeleted={async (id) => {
            setSelectedPhoto(null)
            setAllPhotos((prev) => prev.filter((p) => p.id !== id))
            if (openAlbum) await loadAlbumDetail(openAlbum.id)
            if (openYearAlbum) setOpenYearAlbum((prev) => prev ? { ...prev, photos: prev.photos.filter((p) => p.id !== id) } : null)
          }}
          onUpdated={(updated) => {
            setAlbumPhotos((prev) => prev.map((ap) => ap.photo?.id === updated.id ? { ...ap, photo: updated } : ap))
            setAllPhotos((prev) => prev.map((p) => p.id === updated.id ? updated : p))
            if (openYearAlbum) setOpenYearAlbum((prev) => prev ? { ...prev, photos: prev.photos.map((p) => p.id === updated.id ? updated : p) } : null)
            setSelectedPhoto(updated)
          }}
        />
      )}
    </div>
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────

/** Button that copies a photo to the current user's gallery. Shows a brief success tick. */
function SaveToGalleryButton({ photoId, onError }) {
  const [state, setState] = useState('idle') // idle | saving | done

  const handle = async (e) => {
    e.stopPropagation()
    setState('saving')
    try {
      await copyPhoto(photoId)
      setState('done')
      setTimeout(() => setState('idle'), 2000)
    } catch (err) {
      setState('idle')
      onError(err.message)
    }
  }

  return (
    <button
      onClick={handle}
      disabled={state === 'saving'}
      title={state === 'done' ? 'Saved!' : 'Save to my photos'}
      className={`w-7 h-7 rounded-full shadow flex items-center justify-center transition ${
        state === 'done'
          ? 'bg-green-500 text-white'
          : 'bg-white/90 hover:bg-primary-50 text-slate-600 hover:text-primary-700'
      }`}
    >
      {state === 'done' ? (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
        </svg>
      ) : (
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
            d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
        </svg>
      )}
    </button>
  )
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-md shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <h2 className="font-semibold text-slate-800">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  )
}

function AddPhotosModal({ album, existingPhotoIds, onClose, onAdded, onError }) {
  const [photos, setPhotos] = useState([])
  const [selected, setSelected] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    (async () => {
      try {
        const data = await fetchAllPhotos(0, 500)
        const list = (data?.content || []).filter((p) => !existingPhotoIds.has(p.id))
        setPhotos(list)
      } catch (e) {
        onError(e.message)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const toggle = (id) => {
    setSelected((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id); else n.add(id)
      return n
    })
  }

  const submit = async () => {
    if (selected.size === 0) return
    setSubmitting(true)
    try {
      for (const id of selected) {
        await addPhotoToAlbum(album.id, id)
      }
      onAdded()
    } catch (e) {
      onError(e.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-3xl h-[80vh] shadow-xl flex flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="font-semibold text-slate-800">Add photos to "{album.name}"</h2>
            <p className="text-xs text-slate-500 mt-0.5">Only photos you own can be added.</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : photos.length === 0 ? (
            <p className="text-sm text-slate-500">No photos available to add.</p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {photos.map((p) => {
                const url = getImageUrl(p.filePath)
                const sel = selected.has(p.id)
                return (
                  <button
                    key={p.id}
                    onClick={() => toggle(p.id)}
                    className={`relative aspect-square rounded-lg overflow-hidden border-2 transition ${
                      sel ? 'border-primary-500 ring-2 ring-primary-200' : 'border-transparent'
                    }`}
                  >
                    {url ? (
                      <img src={url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-slate-200" />
                    )}
                    {sel && (
                      <div className="absolute top-1 right-1 w-6 h-6 bg-primary-600 text-white rounded-full flex items-center justify-center">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-between">
          <p className="text-sm text-slate-500">{selected.size} selected</p>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
            <button
              onClick={submit}
              disabled={selected.size === 0 || submitting}
              className="px-4 py-2 text-sm font-medium bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
            >
              {submitting ? 'Adding…' : `Add ${selected.size || ''}`.trim()}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
