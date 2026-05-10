import { useEffect, useRef, useState } from 'react'
import { getImageUrl, updatePhoto, deletePhoto, detectLocation } from '../api/photoApi'
import LocationPicker from './LocationPicker'
import TagEditor from './TagEditor'

// ─── Leaflet map (read-only view) ─────────────────────────────────────────
function MapView({ lat, lng, googleMapsLink }) {
  const mapRef = useRef(null)
  const instanceRef = useRef(null)

  useEffect(() => {
    if (!mapRef.current || instanceRef.current) return
    const L = window.L
    if (!L) return
    const map = L.map(mapRef.current).setView([lat, lng], 13)
    instanceRef.current = map
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
    }).addTo(map)
    const marker = L.marker([lat, lng]).addTo(map)
    if (googleMapsLink) {
      marker
        .bindPopup(`<a href="${googleMapsLink}" target="_blank" rel="noopener noreferrer" style="color:#4f46e5;font-weight:600;">Open in Google Maps ↗</a>`)
        .openPopup()
    }
    return () => { map.remove(); instanceRef.current = null }
  }, [lat, lng, googleMapsLink])

  return <div ref={mapRef} className="w-full h-full" />
}

// ─── Small helpers ────────────────────────────────────────────────────────
function ExifRow({ label, value }) {
  if (!value && value !== 0) return null
  return (
    <div className="flex justify-between py-2 border-b border-slate-100 last:border-0">
      <span className="text-xs text-slate-400 font-medium">{label}</span>
      <span className="text-xs text-slate-700 text-right max-w-[55%] truncate" title={String(value)}>{String(value)}</span>
    </div>
  )
}


function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-medium text-slate-500">{label}</label>
      {children}
    </div>
  )
}

const inputCls = 'w-full text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-300 bg-white'

// ─── Main modal ───────────────────────────────────────────────────────────
export default function PhotoModal({ photo: initialPhoto, onClose, onDeleted, onUpdated }) {
  const [photo, setPhoto]           = useState(initialPhoto)
  const [mode, setMode]             = useState('view')   // 'view' | 'edit'
  const [saving, setSaving]               = useState(false)
  const [deleting, setDeleting]           = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError]                 = useState(null)
  const [showPicker, setShowPicker]       = useState(false)
  const [detecting, setDetecting]         = useState(false)
  const [locationCandidates, setLocationCandidates] = useState(null) // null | [] | [{name,latitude,longitude,score}]

  // Edit form state — mirrors UpdatePhotoRequest
  const [form, setForm] = useState({
    fileName: photo.fileName || '',
    exifData: {
      cameraMake:   photo.exifData?.cameraMake   || '',
      cameraModel:  photo.exifData?.cameraModel  || '',
      iso:          photo.exifData?.iso           ?? '',
      aperture:     photo.exifData?.aperture      ?? '',
      exposureTime: photo.exifData?.exposureTime  || '',
      focalLength:  photo.exifData?.focalLength   ?? '',
      dateTaken:    photo.exifData?.dateTaken
        ? new Date(photo.exifData.dateTaken).toISOString().slice(0, 16)
        : '',
      orientation:  photo.exifData?.orientation   ?? '',
    },
    gpsData: {
      latitude:  photo.gpsData?.latitude  ?? '',
      longitude: photo.gpsData?.longitude ?? '',
      altitude:  photo.gpsData?.altitude  ?? '',
    },
  })

  const imageUrl = getImageUrl(photo.filePath)
  const hasGps   = photo.gpsData?.latitude && photo.gpsData?.longitude

  // Close on Escape
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape' && !showPicker) onClose() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, showPicker])

  function setExif(key, val) { setForm(f => ({ ...f, exifData: { ...f.exifData, [key]: val } })) }
  function setGps(key, val)  { setForm(f => ({ ...f, gpsData:  { ...f.gpsData,  [key]: val } })) }

  // ── Save ────────────────────────────────────────────────────────────────
  async function handleSave() {
    setSaving(true)
    setError(null)
    try {
      // Build request — only send non-empty values
      const req = {}

      if (form.fileName.trim()) req.fileName = form.fileName.trim()

      const ex = form.exifData
      const exifPayload = {}
      if (ex.cameraMake)   exifPayload.cameraMake   = ex.cameraMake
      if (ex.cameraModel)  exifPayload.cameraModel  = ex.cameraModel
      if (ex.iso !== '')   exifPayload.iso           = Number(ex.iso)
      if (ex.aperture !== '') exifPayload.aperture   = Number(ex.aperture)
      if (ex.exposureTime) exifPayload.exposureTime  = ex.exposureTime
      if (ex.focalLength !== '') exifPayload.focalLength = Number(ex.focalLength)
      if (ex.dateTaken)    exifPayload.dateTaken     = ex.dateTaken
      if (ex.orientation !== '') exifPayload.orientation = Number(ex.orientation)
      if (Object.keys(exifPayload).length) req.exifData = exifPayload

      const gp = form.gpsData
      if (gp.latitude !== '' && gp.longitude !== '') {
        req.gpsData = {
          latitude:  Number(gp.latitude),
          longitude: Number(gp.longitude),
          ...(gp.altitude !== '' ? { altitude: Number(gp.altitude) } : {}),
        }
      }

      const updated = await updatePhoto(photo.id, req)
      setPhoto(updated)
      onUpdated?.(updated)
      setMode('view')
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  // ── Delete ───────────────────────────────────────────────────────────────
  async function handleDelete() {
    setDeleting(true)
    setError(null)
    try {
      await deletePhoto(photo.id)
      onDeleted?.(photo.id)
      onClose()
    } catch (e) {
      setError(e.message)
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

  // ── Location picked on map ───────────────────────────────────────────────
  function handleLocationConfirm({ lat, lng }) {
    setGps('latitude',  lat)
    setGps('longitude', lng)
    setShowPicker(false)
  }

  // ── Online location detection ────────────────────────────────────────────
  async function handleDetectLocation() {
    setDetecting(true)
    setLocationCandidates(null)
    setError(null)
    try {
      const candidates = await detectLocation(photo.id)
      setLocationCandidates(candidates || [])
    } catch (e) {
      setError(e.message)
    } finally {
      setDetecting(false)
    }
  }

  function applyCandidate(candidate) {
    setGps('latitude',  candidate.latitude)
    setGps('longitude', candidate.longitude)
    setLocationCandidates(null)
  }

  const formatFileSize = (b) => {
    if (!b) return null
    if (b < 1024) return `${b} B`
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`
    return `${(b / (1024 * 1024)).toFixed(2)} MB`
  }

  return (
    <>
      {/* Location picker overlay */}
      {showPicker && (
        <LocationPicker
          initialLat={form.gpsData.latitude  || photo.gpsData?.latitude}
          initialLng={form.gpsData.longitude || photo.gpsData?.longitude}
          onConfirm={handleLocationConfirm}
          onCancel={() => setShowPicker(false)}
        />
      )}

      {/* Main modal */}
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
        onClick={(e) => { if (e.target === e.currentTarget) onClose() }}
      >
        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex overflow-hidden animate-fadeIn">

          {/* ── LEFT: Image ── */}
          <div className="flex-1 bg-slate-950 flex items-center justify-center min-w-0 relative">
            {imageUrl ? (
              <img src={imageUrl} alt={photo.fileName} className="max-w-full max-h-[92vh] object-contain" />
            ) : (
              <div className="flex flex-col items-center gap-3 text-slate-500">
                <svg className="w-16 h-16 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1}
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <p className="text-sm">No preview</p>
              </div>
            )}
            <button onClick={onClose} className="absolute top-3 right-3 w-8 h-8 bg-black/40 hover:bg-black/60 text-white rounded-full flex items-center justify-center transition-colors">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* ── RIGHT: Details panel ── */}
          <div className="w-80 flex-shrink-0 flex flex-col overflow-y-auto border-l border-slate-100">

            {/* Header row */}
            <div className="px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-2 flex-shrink-0">
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 truncate text-sm" title={photo.fileName}>{photo.fileName}</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {photo.createdAt ? new Date(photo.createdAt).toLocaleString() : ''}
                  {photo.size ? ` · ${formatFileSize(photo.size)}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-1 flex-shrink-0">
                {mode === 'view' ? (
                  <>
                    {/* Edit button */}
                    <button
                      onClick={() => setMode('edit')}
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-primary-600 hover:bg-primary-50 transition-colors"
                      title="Edit"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    {/* Delete button */}
                    <button
                      onClick={() => setConfirmDelete(true)}
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                      title="Delete"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </>
                ) : (
                  <>
                    {/* Save */}
                    <button
                      onClick={handleSave}
                      disabled={saving}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-60"
                    >
                      {saving ? (
                        <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
                      ) : (
                        <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7"/></svg>
                      )}
                      Save
                    </button>
                    {/* Cancel edit */}
                    <button
                      onClick={() => { setMode('view'); setError(null) }}
                      className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Error banner */}
            {error && (
              <div className="mx-4 mt-3 px-3 py-2 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">{error}</div>
            )}

            {/* Delete confirmation */}
            {confirmDelete && (
              <div className="mx-4 mt-3 p-3 bg-rose-50 border border-rose-200 rounded-xl">
                <p className="text-sm font-medium text-rose-700">Delete this photo?</p>
                <p className="text-xs text-rose-500 mt-0.5">This will remove the file from disk. Cannot be undone.</p>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={handleDelete}
                    disabled={deleting}
                    className="flex-1 py-1.5 text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white rounded-lg transition-colors disabled:opacity-60"
                  >
                    {deleting ? 'Deleting…' : 'Yes, delete'}
                  </button>
                  <button
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 py-1.5 text-xs font-medium border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-lg transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* ══ VIEW MODE ══ */}
            {mode === 'view' && (
              <>
                {/* EXIF */}
                {photo.exifData && (
                  <div className="px-5 py-4 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Camera & Settings</p>
                    <ExifRow label="Make"         value={photo.exifData.cameraMake} />
                    <ExifRow label="Model"        value={photo.exifData.cameraModel} />
                    <ExifRow label="Date Taken"   value={photo.exifData.dateTaken ? new Date(photo.exifData.dateTaken).toLocaleString() : null} />
                    <ExifRow label="ISO"          value={photo.exifData.iso} />
                    <ExifRow label="Aperture"     value={photo.exifData.aperture ? `f/${photo.exifData.aperture}` : null} />
                    <ExifRow label="Exposure"     value={photo.exifData.exposureTime} />
                    <ExifRow label="Focal Length" value={photo.exifData.focalLength ? `${photo.exifData.focalLength} mm` : null} />
                    <ExifRow label="Orientation"  value={photo.exifData.orientation} />
                  </div>
                )}

                {/* GPS */}
                {photo.gpsData && (
                  <div className="px-5 py-4 border-b border-slate-100">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Location</p>
                    {(photo.gpsData.city || photo.gpsData.country) && (
                      <p className="text-sm font-medium text-slate-700 mb-2">
                        {[photo.gpsData.city, photo.gpsData.country].filter(Boolean).join(', ')}
                      </p>
                    )}
                    <ExifRow label="Latitude"  value={photo.gpsData.latitude} />
                    <ExifRow label="Longitude" value={photo.gpsData.longitude} />
                    {photo.gpsData.altitude && <ExifRow label="Altitude" value={`${photo.gpsData.altitude} m`} />}
                    {hasGps && (
                      <div className="mt-3 h-40 rounded-lg overflow-hidden border border-slate-200 relative">
                        <MapView lat={parseFloat(photo.gpsData.latitude)} lng={parseFloat(photo.gpsData.longitude)} googleMapsLink={photo.gpsData.googleMapsLink} />
                      </div>
                    )}
                    {photo.gpsData.googleMapsLink && (
                      <a href={photo.gpsData.googleMapsLink} target="_blank" rel="noopener noreferrer"
                        className="mt-3 flex items-center gap-1.5 text-xs text-primary-600 hover:text-primary-800 font-medium transition-colors">
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        View on Google Maps ↗
                      </a>
                    )}
                  </div>
                )}

              </>
            )}

            {/* ══ EDIT MODE ══ */}
            {mode === 'edit' && (
              <div className="px-5 py-4 space-y-5">

                {/* Filename */}
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">File</p>
                  <Field label="Filename">
                    <input className={inputCls} value={form.fileName}
                      onChange={(e) => setForm(f => ({ ...f, fileName: e.target.value }))} />
                  </Field>
                </div>

                {/* EXIF */}
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Camera & Settings</p>
                  <div className="space-y-2.5">
                    <Field label="Camera Make">
                      <input className={inputCls} value={form.exifData.cameraMake} onChange={(e) => setExif('cameraMake', e.target.value)} />
                    </Field>
                    <Field label="Camera Model">
                      <input className={inputCls} value={form.exifData.cameraModel} onChange={(e) => setExif('cameraModel', e.target.value)} />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="ISO">
                        <input type="number" className={inputCls} value={form.exifData.iso} onChange={(e) => setExif('iso', e.target.value)} />
                      </Field>
                      <Field label="Aperture (f/)">
                        <input type="number" step="0.1" className={inputCls} value={form.exifData.aperture} onChange={(e) => setExif('aperture', e.target.value)} />
                      </Field>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Exposure Time">
                        <input className={inputCls} placeholder="1/200" value={form.exifData.exposureTime} onChange={(e) => setExif('exposureTime', e.target.value)} />
                      </Field>
                      <Field label="Focal Length (mm)">
                        <input type="number" step="0.1" className={inputCls} value={form.exifData.focalLength} onChange={(e) => setExif('focalLength', e.target.value)} />
                      </Field>
                    </div>
                    <Field label="Date Taken">
                      <input type="datetime-local" className={inputCls} value={form.exifData.dateTaken} onChange={(e) => setExif('dateTaken', e.target.value)} />
                    </Field>
                    <Field label="Orientation">
                      <input type="number" className={inputCls} value={form.exifData.orientation} onChange={(e) => setExif('orientation', e.target.value)} />
                    </Field>
                  </div>
                </div>

                {/* GPS */}
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Location</p>
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      onClick={() => setShowPicker(true)}
                      className="w-full flex items-center justify-center gap-2 py-2.5 border-2 border-dashed border-primary-300 text-primary-600 hover:border-primary-500 hover:bg-primary-50 rounded-lg text-xs font-medium transition-colors"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                      </svg>
                      {form.gpsData.latitude && form.gpsData.longitude
                        ? `📍 ${Number(form.gpsData.latitude).toFixed(5)}, ${Number(form.gpsData.longitude).toFixed(5)}`
                        : 'Pick location on map'}
                    </button>

                    {/* Search location online */}
                    <button
                      type="button"
                      onClick={handleDetectLocation}
                      disabled={detecting}
                      className="w-full flex items-center justify-center gap-2 py-2.5 border-2 border-dashed border-indigo-300 text-indigo-600 hover:border-indigo-500 hover:bg-indigo-50 rounded-lg text-xs font-medium transition-colors disabled:opacity-60"
                    >
                      {detecting ? (
                        <>
                          <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                          </svg>
                          Searching…
                        </>
                      ) : (
                        <>
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                          </svg>
                          Search location online
                        </>
                      )}
                    </button>

                    {/* Location candidates panel */}
                    {locationCandidates !== null && (
                      <div className="rounded-lg border border-indigo-200 bg-indigo-50 overflow-hidden">
                        <div className="flex items-center justify-between px-3 py-2 border-b border-indigo-200">
                          <span className="text-xs font-semibold text-indigo-700">
                            {locationCandidates.length === 0
                              ? 'No landmarks detected'
                              : `${locationCandidates.length} location${locationCandidates.length !== 1 ? 's' : ''} found`}
                          </span>
                          <button
                            onClick={() => setLocationCandidates(null)}
                            className="text-indigo-400 hover:text-indigo-600 text-sm leading-none"
                          >×</button>
                        </div>

                        {locationCandidates.length === 0 ? (
                          <p className="px-3 py-2 text-xs text-indigo-600">
                            This photo doesn't contain a recognizable landmark. Try picking the location on the map instead.
                          </p>
                        ) : (
                          <ul>
                            {locationCandidates.map((c, i) => (
                              <li key={i}>
                                <button
                                  type="button"
                                  onClick={() => applyCandidate(c)}
                                  className="w-full text-left px-3 py-2.5 hover:bg-indigo-100 transition-colors border-b border-indigo-100 last:border-0"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-medium text-slate-800">{c.name}</span>
                                    <span className="text-[10px] text-indigo-500 shrink-0">
                                      {Math.round(c.score * 100)}% match
                                    </span>
                                  </div>
                                  <span className="text-[10px] text-slate-400">
                                    {c.latitude.toFixed(5)}, {c.longitude.toFixed(5)}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Latitude">
                        <input type="number" step="any" className={inputCls} value={form.gpsData.latitude} onChange={(e) => setGps('latitude', e.target.value)} />
                      </Field>
                      <Field label="Longitude">
                        <input type="number" step="any" className={inputCls} value={form.gpsData.longitude} onChange={(e) => setGps('longitude', e.target.value)} />
                      </Field>
                    </div>
                    <Field label="Altitude (m)">
                      <input type="number" step="any" className={inputCls} value={form.gpsData.altitude} onChange={(e) => setGps('altitude', e.target.value)} />
                    </Field>
                  </div>
                </div>
              </div>
            )}

            {/* ══ TAGS — always visible, regardless of mode ══ */}
            <div className="px-5 py-4 border-t border-slate-100 mt-auto">
              <TagEditor
                photo={photo}
                onPhotoUpdated={(updated) => {
                  setPhoto(updated)
                  onUpdated?.(updated)
                }}
              />
            </div>

          </div>
        </div>
      </div>
    </>
  )
}
