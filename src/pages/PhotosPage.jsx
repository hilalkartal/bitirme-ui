import { useState, useEffect, useRef } from 'react'
import { fetchAllPhotos, uploadPhoto, getImageUrl, searchTags } from '../api/photoApi'
import PhotoModal from '../components/PhotoModal'
import BackendOffline from '../components/BackendOffline'

function TagBadge({ tag }) {
  const colors = {
    FACE: 'bg-rose-100 text-rose-700',
    PLACE: 'bg-emerald-100 text-emerald-700',
    CAMERA: 'bg-sky-100 text-sky-700',
    CUSTOM: 'bg-amber-100 text-amber-700',
  }
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${colors[tag.tagType] || 'bg-slate-100 text-slate-600'}`}>
      {tag.name}
    </span>
  )
}

function PhotoCard({ photo, onClick }) {
  const imageUrl = getImageUrl(photo.filePath)
  const tags = photo.photoTags?.slice(0, 3) || []

  return (
    <div
      className="photo-card group relative bg-white rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-200 cursor-pointer border border-slate-100"
      onClick={() => onClick(photo)}
    >
      {/* Image */}
      <div className="aspect-square bg-slate-100 overflow-hidden">
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={photo.fileName}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={(e) => { e.target.style.display = 'none' }}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center">
            <svg className="w-12 h-12 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
        )}
      </div>

      {/* Hover overlay */}
      <div className="photo-overlay absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-0 transition-opacity duration-200 pointer-events-none" />

      {/* Bottom info */}
      <div className="p-3">
        <p className="text-sm font-medium text-slate-700 truncate" title={photo.fileName}>
          {photo.fileName}
        </p>
        <p className="text-xs text-slate-400 mt-0.5">
          {photo.exifData?.dateTaken
            ? new Date(photo.exifData.dateTaken).toLocaleDateString()
            : photo.createdAt
            ? new Date(photo.createdAt).toLocaleDateString()
            : 'Unknown date'}
        </p>
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-2">
            {tags.map((pt) => (
              <TagBadge key={pt.id} tag={pt.tag} />
            ))}
            {photo.photoTags?.length > 3 && (
              <span className="text-xs text-slate-400">+{photo.photoTags.length - 3}</span>
            )}
          </div>
        )}
        {photo.gpsData?.city && (
          <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            {photo.gpsData.city}
          </p>
        )}
      </div>
    </div>
  )
}

const TAG_COLORS = {
  FACE: 'bg-rose-100 text-rose-700 border-rose-200',
  PLACE: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  CAMERA: 'bg-sky-100 text-sky-700 border-sky-200',
  CUSTOM: 'bg-amber-100 text-amber-700 border-amber-200',
}

export default function PhotosPage() {
  const [photos, setPhotos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [selectedPhoto, setSelectedPhoto] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadSuccess, setUploadSuccess] = useState(false)
  const [search, setSearch] = useState('')
  const [sortOrder, setSortOrder] = useState('newest')   // 'newest' | 'oldest'
  const [selectedTags, setSelectedTags] = useState([])   // { id, name, tagType }[]
  const [tagInput, setTagInput] = useState('')
  const [tagSuggestions, setTagSuggestions] = useState([])
  const [showTagDrop, setShowTagDrop] = useState(false)
  const tagInputRef = useRef()
  const tagDropRef = useRef()
  const fileInputRef = useRef()
  const debounceRef = useRef()

  const load = async () => {
    try {
      setLoading(true)
      setError(null)
      const data = await fetchAllPhotos(0, 100)
      setPhotos(data?.content || [])
    } catch (e) {
      setError(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  // Reload when the active user changes
  useEffect(() => {
    const handler = () => load()
    window.addEventListener('bitirme:userChanged', handler)
    return () => window.removeEventListener('bitirme:userChanged', handler)
  }, [])

  // Debounced tag autocomplete
  useEffect(() => {
    clearTimeout(debounceRef.current)
    if (tagInput.length < 2) { setTagSuggestions([]); return }
    debounceRef.current = setTimeout(async () => {
      const results = await searchTags(tagInput)
      // Filter out tags already selected
      const filtered = results.filter(
        (t) => !selectedTags.some((s) => s.id === t.id)
      )
      setTagSuggestions(filtered)
      setShowTagDrop(filtered.length > 0)
    }, 280)
  }, [tagInput, selectedTags])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (tagDropRef.current && !tagDropRef.current.contains(e.target) &&
          tagInputRef.current && !tagInputRef.current.contains(e.target)) {
        setShowTagDrop(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const addTagFilter = (tag) => {
    setSelectedTags((prev) => prev.some((t) => t.id === tag.id) ? prev : [...prev, tag])
    setTagInput('')
    setTagSuggestions([])
    setShowTagDrop(false)
    tagInputRef.current?.focus()
  }

  const removeTagFilter = (tagId) => {
    setSelectedTags((prev) => prev.filter((t) => t.id !== tagId))
  }

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files)
    if (!files.length) return
    setUploading(true)
    try {
      await Promise.all(files.map(uploadPhoto))
      setUploadSuccess(true)
      setTimeout(() => setUploadSuccess(false), 3000)
      await load()
    } catch (err) {
      setError('Upload failed: ' + err.message)
    } finally {
      setUploading(false)
      e.target.value = ''
    }
  }

  const getPhotoDate = (p) => {
    const d = p.exifData?.dateTaken || p.createdAt
    return d ? new Date(d).getTime() : 0
  }

  const sorted = [...photos].sort((a, b) =>
    sortOrder === 'newest' ? getPhotoDate(b) - getPhotoDate(a) : getPhotoDate(a) - getPhotoDate(b)
  )

  const filtered = sorted.filter((p) => {
    // Text search: match filename, city, or any tag name
    const q = search.toLowerCase()
    const photoDate = p.exifData?.dateTaken || p.createdAt
    const textOk = !search ||
      p.fileName?.toLowerCase().includes(q) ||
      p.gpsData?.city?.toLowerCase().includes(q) ||
      p.gpsData?.country?.toLowerCase().includes(q) ||
      p.photoTags?.some((pt) => pt.tag?.name?.toLowerCase().includes(q)) ||
      (photoDate && new Date(photoDate).getFullYear().toString().includes(q))

    // Multi-tag filter: photo must have ALL selected tags
    const tagsOk = selectedTags.length === 0 ||
      selectedTags.every((sel) =>
        p.photoTags?.some((pt) => pt.tag?.id === sel.id)
      )

    return textOk && tagsOk
  })

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-8 py-5 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-xl font-bold text-slate-800">All Photos</h1>
            <p className="text-sm text-slate-500 mt-0.5">{photos.length} photo{photos.length !== 1 ? 's' : ''}</p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {/* Text search */}
            <div className="relative">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search name, location, tags…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-300 w-52"
              />
            </div>
            {/* Sort toggle */}
            <button
              onClick={() => setSortOrder((o) => o === 'newest' ? 'oldest' : 'newest')}
              className="flex items-center gap-1.5 px-3 py-2 text-sm text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
              title="Toggle sort order"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d={sortOrder === 'newest'
                    ? 'M3 4h13M3 8h9m-9 4h6m4 0l4-4m0 0l4 4m-4-4v12'
                    : 'M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4'} />
              </svg>
              {sortOrder === 'newest' ? 'Newest' : 'Oldest'}
            </button>
            {/* Upload button */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center gap-2 px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
          >
            {uploading ? (
              <>
                <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Uploading…
              </>
            ) : (
              <>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                </svg>
                Upload Photos
              </>
            )}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleUpload}
          />
        </div>
        </div>

        {/* Tag filter row */}
        <div className="mt-3 flex items-center gap-2 flex-wrap">
          <span className="text-xs font-medium text-slate-500 shrink-0">Filter by tags:</span>

          {/* Selected tag pills */}
          {selectedTags.map((tag) => (
            <span
              key={tag.id}
              className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full border font-medium ${TAG_COLORS[tag.tagType] || 'bg-slate-100 text-slate-600 border-slate-200'}`}
            >
              {tag.name}
              <button
                onClick={() => removeTagFilter(tag.id)}
                className="hover:opacity-70 leading-none"
                aria-label={`Remove ${tag.name} filter`}
              >
                ×
              </button>
            </span>
          ))}

          {/* Tag autocomplete input */}
          <div className="relative">
            <input
              ref={tagInputRef}
              type="text"
              placeholder="Add tag filter…"
              value={tagInput}
              onChange={(e) => { setTagInput(e.target.value); setShowTagDrop(true) }}
              onFocus={() => tagSuggestions.length > 0 && setShowTagDrop(true)}
              className="text-xs px-3 py-1 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary-300 w-36"
            />
            {showTagDrop && tagSuggestions.length > 0 && (
              <div
                ref={tagDropRef}
                className="absolute top-full left-0 mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-20 min-w-48 max-h-52 overflow-y-auto"
              >
                {tagSuggestions.map((tag) => (
                  <button
                    key={tag.id}
                    onMouseDown={(e) => { e.preventDefault(); addTagFilter(tag) }}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center gap-2"
                  >
                    <span className={`px-1.5 py-0.5 rounded-full font-medium ${TAG_COLORS[tag.tagType] || 'bg-slate-100 text-slate-600'}`}>
                      {tag.tagType}
                    </span>
                    {tag.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {selectedTags.length > 0 && (
            <button
              onClick={() => setSelectedTags([])}
              className="text-xs text-slate-400 hover:text-slate-600 underline"
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Success toast */}
      {uploadSuccess && (
        <div className="mx-8 mt-4 px-4 py-3 bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm rounded-lg flex items-center gap-2">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          Photos uploaded successfully!
        </div>
      )}

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-8">
        {loading && (
          <div className="flex flex-col items-center justify-center h-64 gap-3">
            <svg className="w-8 h-8 animate-spin text-primary-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
            </svg>
            <p className="text-slate-500 text-sm">Loading photos…</p>
          </div>
        )}

        {error && !loading && (
          error.isConnectionError ? (
            <BackendOffline onRetry={load} />
          ) : (
            <div className="flex flex-col items-center justify-center h-64 gap-3">
              <svg className="w-12 h-12 text-rose-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-slate-600 font-medium">Could not load photos</p>
              <p className="text-sm text-slate-400">{error.message}</p>
              <button onClick={load} className="mt-2 px-4 py-2 bg-primary-600 text-white text-sm rounded-lg hover:bg-primary-700">
                Retry
              </button>
            </div>
          )
        )}

        {!loading && !error && filtered.length === 0 && (
          <div className="flex flex-col items-center justify-center h-64 gap-3">
            <svg className="w-16 h-16 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            <p className="text-slate-500 font-medium">
              {search || selectedTags.length > 0 ? 'No photos match your filters' : 'No photos yet'}
            </p>
            {!search && selectedTags.length === 0 && (
              <p className="text-sm text-slate-400">Upload your first photo to get started</p>
            )}
          </div>
        )}

        {!loading && !error && filtered.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {filtered.map((photo) => (
              <PhotoCard key={photo.id} photo={photo} onClick={setSelectedPhoto} />
            ))}
          </div>
        )}
      </div>

      {/* Modal */}
      {selectedPhoto && (
        <PhotoModal
          photo={selectedPhoto}
          onClose={() => setSelectedPhoto(null)}
          onDeleted={(id) => {
            setPhotos((prev) => prev.filter((p) => p.id !== id))
            setSelectedPhoto(null)
          }}
          onUpdated={(updated) => {
            setPhotos((prev) => prev.map((p) => p.id === updated.id ? updated : p))
            setSelectedPhoto(updated)
          }}
        />
      )}
    </div>
  )
}
