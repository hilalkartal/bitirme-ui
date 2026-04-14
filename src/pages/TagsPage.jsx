import { useState, useEffect, useRef } from 'react'
import { fetchAllPhotos, getImageUrl, renameTag } from '../api/photoApi'
import PhotoModal from '../components/PhotoModal'
import BackendOffline from '../components/BackendOffline'

const TAG_TYPE_CONFIG = {
  FACE: {
    label: 'People',
    color: 'bg-rose-100 text-rose-700 border-rose-200',
    dot: 'bg-rose-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      </svg>
    ),
  },
  PLACE: {
    label: 'Places',
    color: 'bg-emerald-100 text-emerald-700 border-emerald-200',
    dot: 'bg-emerald-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  CAMERA: {
    label: 'Camera',
    color: 'bg-sky-100 text-sky-700 border-sky-200',
    dot: 'bg-sky-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
      </svg>
    ),
  },
  CUSTOM: {
    label: 'Custom',
    color: 'bg-amber-100 text-amber-700 border-amber-200',
    dot: 'bg-amber-400',
    icon: (
      <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a2 2 0 012-2z" />
      </svg>
    ),
  },
}

export default function TagsPage() {
  const [tagMap, setTagMap]         = useState({}) // { `${type}__${name}`: { tag, photos } }
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState(null)
  const [selectedTag, setSelectedTag]   = useState(null)
  const [selectedPhoto, setSelectedPhoto] = useState(null)

  // Inline rename state
  const [editingKey, setEditingKey]   = useState(null)  // tagMap key being edited
  const [editingName, setEditingName] = useState('')
  const [renamingKey, setRenamingKey] = useState(null)  // key currently saving
  const [renameError, setRenameError] = useState(null)
  const editInputRef                  = useRef(null)

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true)
        const data = await fetchAllPhotos(0, 500)
        const photos = data?.content || []

        // Build tag → photos map
        const map = {}
        photos.forEach((photo) => {
          photo.photoTags?.forEach((pt) => {
            const key = `${pt.tag.tagType}__${pt.tag.name}`
            if (!map[key]) map[key] = { tag: pt.tag, photos: [] }
            map[key].photos.push(photo)
          })
        })
        setTagMap(map)
      } catch (e) {
        setError(e)
      } finally {
        setLoading(false)
      }
    }
    load()
    window.addEventListener('bitirme:userChanged', load)
    return () => window.removeEventListener('bitirme:userChanged', load)
  }, [])

  // Focus edit input when it appears
  useEffect(() => {
    if (editingKey) setTimeout(() => editInputRef.current?.focus(), 0)
  }, [editingKey])

  function startRename(e, key, currentName) {
    e.stopPropagation()
    setEditingKey(key)
    setEditingName(currentName)
    setRenameError(null)
  }

  function cancelRename() {
    setEditingKey(null)
    setEditingName('')
    setRenameError(null)
  }

  async function commitRename(key) {
    const trimmed = editingName.trim()
    const { tag } = tagMap[key]
    if (!trimmed || trimmed === tag.name) { cancelRename(); return }

    setRenamingKey(key)
    setRenameError(null)
    try {
      const updatedTag = await renameTag(tag.id, trimmed)
      const newKey = `${updatedTag.tagType}__${updatedTag.name}`

      setTagMap((prev) => {
        const next = {}
        Object.entries(prev).forEach(([k, v]) => {
          if (k === key) {
            // Re-key with new name; update tag inside every photo too
            next[newKey] = {
              tag: updatedTag,
              photos: v.photos.map((photo) => ({
                ...photo,
                photoTags: photo.photoTags.map((pt) =>
                  pt.tag.id === tag.id ? { ...pt, tag: updatedTag } : pt
                ),
              })),
            }
          } else {
            next[k] = v
          }
        })
        return next
      })

      // Keep selection in sync if this tag was selected
      if (selectedTag === key) setSelectedTag(newKey)
      cancelRename()
    } catch (err) {
      setRenameError(err.message)
    } finally {
      setRenamingKey(null)
    }
  }

  // Group by tagType
  const grouped = {}
  Object.values(tagMap).forEach(({ tag, photos }) => {
    if (!grouped[tag.tagType]) grouped[tag.tagType] = []
    grouped[tag.tagType].push({ tag, photos })
  })

  // If a tag is selected, show its photos
  const selectedEntry = selectedTag ? Object.values(tagMap).find(({ tag }) =>
    `${tag.tagType}__${tag.name}` === selectedTag
  ) : null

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
        ? <BackendOffline onRetry={() => window.location.reload()} />
        : <div className="flex-1 flex items-center justify-center"><p className="text-slate-500">{error.message}</p></div>
      }
    </div>
  )

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-8 py-5 border-b border-slate-200 bg-white flex items-center gap-4">
        {selectedEntry && (
          <button onClick={() => setSelectedTag(null)} className="text-slate-400 hover:text-slate-600 transition-colors flex-shrink-0">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div className="min-w-0">
          {selectedEntry && editingKey === selectedTag ? (
            /* Inline edit in header */
            <div className="flex items-center gap-2">
              <input
                ref={editInputRef}
                value={editingName}
                onChange={(e) => setEditingName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter')  commitRename(selectedTag)
                  if (e.key === 'Escape') cancelRename()
                }}
                onBlur={cancelRename}
                className="text-xl font-bold text-slate-800 bg-transparent border-b-2 border-primary-400 outline-none"
              />
              {renamingKey === selectedTag && (
                <svg className="w-4 h-4 animate-spin text-primary-500 flex-shrink-0" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                </svg>
              )}
            </div>
          ) : (
            <div className="group flex items-center gap-2">
              <h1 className="text-xl font-bold text-slate-800 truncate">
                {selectedEntry ? selectedEntry.tag.name : 'Tags'}
              </h1>
              {selectedEntry && (
                <button
                  onClick={(e) => startRename(e, selectedTag, selectedEntry.tag.name)}
                  className="opacity-0 group-hover:opacity-50 hover:!opacity-100 transition-opacity flex-shrink-0"
                  title="Rename tag"
                >
                  <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 012.828 2.828L11.828 15.828a2 2 0 01-1.414.586H9v-2.414a2 2 0 01.586-1.414z"/>
                  </svg>
                </button>
              )}
            </div>
          )}
          <p className="text-sm text-slate-500 mt-0.5">
            {selectedEntry
              ? `${selectedEntry.photos.length} photo${selectedEntry.photos.length !== 1 ? 's' : ''}`
              : `${Object.keys(tagMap).length} unique tags`}
          </p>
          {renameError && <p className="text-xs text-rose-500 mt-1">{renameError}</p>}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-8">
        {!selectedEntry && (
          <>
            {Object.keys(grouped).length === 0 && (
              <div className="flex flex-col items-center justify-center h-64 gap-3">
                <svg className="w-16 h-16 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                    d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a2 2 0 012-2z" />
                </svg>
                <p className="text-slate-500 font-medium">No tags found</p>
                <p className="text-sm text-slate-400">Upload photos to auto-generate tags</p>
              </div>
            )}

            {Object.entries(grouped).map(([type, entries]) => {
              const config = TAG_TYPE_CONFIG[type] || TAG_TYPE_CONFIG.CUSTOM
              return (
                <div key={type} className="mb-10">
                  <div className="flex items-center gap-2 mb-4">
                    <span className={`p-1.5 rounded-lg border ${config.color}`}>{config.icon}</span>
                    <h2 className="text-base font-semibold text-slate-700">{config.label}</h2>
                    <span className="text-xs text-slate-400 ml-1">{entries.length}</span>
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {entries.map(({ tag, photos }) => {
                      const key       = `${tag.tagType}__${tag.name}`
                      const isEditing = editingKey === key
                      const isSaving  = renamingKey === key

                      return (
                        <div
                          key={key}
                          className={`group flex items-center gap-2 px-4 py-2.5 rounded-xl border transition-all
                            ${config.color} bg-white
                            ${isEditing ? 'ring-2 ring-primary-400 shadow-sm' : 'hover:shadow-sm cursor-pointer'}
                          `}
                          onClick={() => !isEditing && setSelectedTag(key)}
                        >
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${config.dot}`} />

                          {isEditing ? (
                            /* ── Inline edit input ── */
                            <input
                              ref={editInputRef}
                              value={editingName}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => setEditingName(e.target.value)}
                              onKeyDown={(e) => {
                                e.stopPropagation()
                                if (e.key === 'Enter')  commitRename(key)
                                if (e.key === 'Escape') cancelRename()
                              }}
                              onBlur={cancelRename}
                              className="text-sm font-medium bg-transparent outline-none min-w-0 w-28"
                              style={{ color: 'inherit' }}
                            />
                          ) : (
                            /* ── Clickable name (pencil on hover) ── */
                            <span className="flex items-center gap-1">
                              <span className="text-sm font-medium">{tag.name}</span>
                              <span
                                onClick={(e) => startRename(e, key, tag.name)}
                                className="opacity-0 group-hover:opacity-40 hover:!opacity-100 transition-opacity cursor-pointer"
                                title="Rename"
                              >
                                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                                    d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 012.828 2.828L11.828 15.828a2 2 0 01-1.414.586H9v-2.414a2 2 0 01.586-1.414z"/>
                                </svg>
                              </span>
                            </span>
                          )}

                          {isSaving ? (
                            <svg className="w-3 h-3 animate-spin opacity-60 flex-shrink-0" fill="none" viewBox="0 0 24 24">
                              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                            </svg>
                          ) : (
                            <span className="ml-1 text-xs opacity-60 bg-white/60 rounded-full px-1.5 py-0.5 flex-shrink-0">
                              {photos.length}
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </>
        )}

        {/* Tag photos grid */}
        {selectedEntry && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {selectedEntry.photos.map((photo) => {
              const url = getImageUrl(photo.filePath)
              return (
                <div
                  key={photo.id}
                  className="aspect-square bg-slate-100 rounded-xl overflow-hidden cursor-pointer hover:shadow-md transition-shadow border border-slate-100"
                  onClick={() => setSelectedPhoto(photo)}
                >
                  {url ? (
                    <img src={url} alt={photo.fileName} className="w-full h-full object-cover hover:scale-105 transition-transform duration-300" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <svg className="w-10 h-10 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                          d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                      </svg>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      {selectedPhoto && (
        <PhotoModal
          photo={selectedPhoto}
          onClose={() => setSelectedPhoto(null)}
          onDeleted={(id) => {
            setTagMap((prev) => {
              const next = {}
              Object.entries(prev).forEach(([k, v]) => {
                const filtered = v.photos.filter((p) => p.id !== id)
                if (filtered.length > 0) next[k] = { ...v, photos: filtered }
              })
              return next
            })
            setSelectedPhoto(null)
          }}
          onUpdated={(updated) => {
            setTagMap((prev) => {
              const next = {}
              Object.entries(prev).forEach(([k, v]) => {
                next[k] = { ...v, photos: v.photos.map((p) => p.id === updated.id ? updated : p) }
              })
              return next
            })
            setSelectedPhoto(updated)
          }}
        />
      )}
    </div>
  )
}
