import { useState, useEffect } from 'react'
import { fetchAllPhotos, getImageUrl } from '../api/photoApi'
import PhotoModal from '../components/PhotoModal'
import BackendOffline from '../components/BackendOffline'

/**
 * Albums page — groups photos by the month/year they were taken (or uploaded).
 * Since the backend doesn't yet have an album entity, this provides a
 * time-based auto-grouping as a useful fallback.
 */
export default function AlbumsPage() {
  const [albums, setAlbums] = useState([]) // [{ label, photos }]
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [openAlbum, setOpenAlbum] = useState(null)
  const [selectedPhoto, setSelectedPhoto] = useState(null)

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true)
        const data = await fetchAllPhotos(0, 500)
        const photos = data?.content || []

        // Group by month/year
        const groups = {}
        photos.forEach((photo) => {
          const raw = photo.exifData?.dateTaken || photo.createdAt
          const d = raw ? new Date(raw) : null
          const key = d
            ? `${d.toLocaleString('default', { month: 'long' })} ${d.getFullYear()}`
            : 'Unknown Date'
          if (!groups[key]) groups[key] = { label: key, photos: [], date: d }
          groups[key].photos.push(photo)
        })

        // Sort newest first
        const sorted = Object.values(groups).sort((a, b) => {
          if (!a.date) return 1
          if (!b.date) return -1
          return b.date - a.date
        })
        setAlbums(sorted)
      } catch (e) {
        setError(e)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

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

  const currentAlbum = openAlbum ? albums.find((a) => a.label === openAlbum) : null

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Header */}
      <div className="px-8 py-5 border-b border-slate-200 bg-white flex items-center gap-4">
        {currentAlbum && (
          <button onClick={() => setOpenAlbum(null)} className="text-slate-400 hover:text-slate-600 transition-colors">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
        )}
        <div>
          <h1 className="text-xl font-bold text-slate-800">
            {currentAlbum ? currentAlbum.label : 'Albums'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {currentAlbum
              ? `${currentAlbum.photos.length} photo${currentAlbum.photos.length !== 1 ? 's' : ''}`
              : `${albums.length} album${albums.length !== 1 ? 's' : ''} · auto-grouped by month`}
          </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-8">
        {!currentAlbum && (
          <>
            {albums.length === 0 && (
              <div className="flex flex-col items-center justify-center h-64 gap-3">
                <svg className="w-16 h-16 text-slate-200" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                </svg>
                <p className="text-slate-500 font-medium">No albums yet</p>
                <p className="text-sm text-slate-400">Upload photos to create automatic albums</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
              {albums.map((album) => {
                // Pick cover = first 4 photos
                const covers = album.photos.slice(0, 4)
                return (
                  <button
                    key={album.label}
                    onClick={() => setOpenAlbum(album.label)}
                    className="text-left group bg-white rounded-2xl overflow-hidden border border-slate-100 shadow-sm hover:shadow-md transition-all"
                  >
                    {/* Cover collage */}
                    <div className="aspect-video bg-slate-100 grid grid-cols-2 gap-0.5 overflow-hidden">
                      {covers.length > 0 ? (
                        covers.map((photo, i) => {
                          const url = getImageUrl(photo.filePath)
                          return (
                            <div key={i} className="overflow-hidden bg-slate-200">
                              {url ? (
                                <img
                                  src={url}
                                  alt=""
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center">
                                  <svg className="w-6 h-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                                      d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                                  </svg>
                                </div>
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
                    {/* Label */}
                    <div className="px-4 py-3">
                      <p className="font-semibold text-slate-700 text-sm">{album.label}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {album.photos.length} photo{album.photos.length !== 1 ? 's' : ''}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </>
        )}

        {/* Album open: photo grid */}
        {currentAlbum && (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {currentAlbum.photos.map((photo) => {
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
            setAlbums((prev) => prev
              .map((a) => ({ ...a, photos: a.photos.filter((p) => p.id !== id) }))
              .filter((a) => a.photos.length > 0)
            )
            setSelectedPhoto(null)
          }}
          onUpdated={(updated) => {
            setAlbums((prev) => prev.map((a) => ({
              ...a,
              photos: a.photos.map((p) => p.id === updated.id ? updated : p),
            })))
            setSelectedPhoto(updated)
          }}
        />
      )}
    </div>
  )
}
