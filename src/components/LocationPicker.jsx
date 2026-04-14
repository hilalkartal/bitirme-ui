import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

/**
 * Full-screen map overlay rendered via a portal (so it escapes any
 * parent overflow / stacking-context issues).
 *
 * User clicks anywhere to drop a draggable pin; Confirm sends
 * { lat, lng } back via onConfirm.
 */
export default function LocationPicker({ initialLat, initialLng, onConfirm, onCancel }) {
  const mapRef     = useRef(null)
  const instanceRef = useRef(null)

  const defaultLat = initialLat ? parseFloat(initialLat) : 39.9255   // Turkey centre
  const defaultLng = initialLng ? parseFloat(initialLng) : 32.8663

  const [picked, setPicked] = useState(
    initialLat && initialLng
      ? { lat: parseFloat(initialLat), lng: parseFloat(initialLng) }
      : null
  )
  const [label, setLabel] = useState(null)
  const [leafletReady, setLeafletReady] = useState(!!window.L)

  // Close on Escape
  useEffect(() => {
    const h = (e) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onCancel])

  // Wait for window.L if it hasn't loaded yet
  useEffect(() => {
    if (window.L) { setLeafletReady(true); return }
    const id = setInterval(() => {
      if (window.L) { setLeafletReady(true); clearInterval(id) }
    }, 100)
    return () => clearInterval(id)
  }, [])

  // Init Leaflet once the div is in the DOM and window.L exists
  useEffect(() => {
    if (!leafletReady || !mapRef.current || instanceRef.current) return

    const L = window.L
    const container = mapRef.current

    // Fix React StrictMode double-mount: Leaflet sets _leaflet_id on the container
    if (container._leaflet_id) {
      delete container._leaflet_id
    }

    const map = L.map(container, { zoomControl: true }).setView([defaultLat, defaultLng], defaultLat === 39.9255 ? 6 : 13)
    instanceRef.current = map

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© <a href="https://openstreetmap.org">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map)

    // If we already have coordinates, drop a marker there
    let marker = null
    if (initialLat && initialLng) {
      marker = L.marker([defaultLat, defaultLng], { draggable: true }).addTo(map)
      marker.on('dragend', (e) => {
        const { lat, lng } = e.target.getLatLng()
        setPicked({ lat, lng })
        fetchLabel(lat, lng)
      })
    }

    // Click to place / move pin
    map.on('click', (e) => {
      const { lat, lng } = e.latlng
      setPicked({ lat, lng })
      fetchLabel(lat, lng)

      if (marker) {
        marker.setLatLng([lat, lng])
      } else {
        marker = L.marker([lat, lng], { draggable: true }).addTo(map)
        marker.on('dragend', (ev) => {
          const p = ev.target.getLatLng()
          setPicked({ lat: p.lat, lng: p.lng })
          fetchLabel(p.lat, p.lng)
        })
      }
    })

    return () => {
      map.remove()
      instanceRef.current = null
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafletReady])

  async function fetchLabel(lat, lng) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
        { headers: { 'Accept-Language': 'en' } }
      )
      const data = await res.json()
      const addr = data.address || {}
      const city    = addr.city || addr.town || addr.village || ''
      const country = addr.country || ''
      setLabel([city, country].filter(Boolean).join(', ') || data.display_name)
    } catch {
      setLabel(null)
    }
  }

  const content = (
    <div className="fixed inset-0 flex flex-col" style={{ zIndex: 9999 }}>
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 py-3 bg-white shadow-md flex-shrink-0">
        <div>
          <p className="font-semibold text-slate-800">Pick a Location</p>
          <p className="text-xs text-slate-500 mt-0.5">
            {!leafletReady
              ? 'Loading map…'
              : picked
              ? label
                ? `📍 ${label}`
                : `📍 ${picked.lat.toFixed(6)}, ${picked.lng.toFixed(6)}`
              : 'Click anywhere on the map to place a pin'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onCancel}
            className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => picked && onConfirm(picked)}
            disabled={!picked}
            className="px-4 py-2 text-sm font-medium bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Confirm Location
          </button>
        </div>
      </div>

      {/* Map area */}
      {!leafletReady ? (
        <div className="flex-1 bg-slate-100 flex items-center justify-center">
          <p className="text-slate-500 text-sm">Loading Leaflet…</p>
        </div>
      ) : (
        <div ref={mapRef} style={{ flex: 1, minHeight: 0 }} />
      )}

      {/* Coordinates pill */}
      {picked && (
        <div
          className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur text-xs text-slate-700 px-4 py-2 rounded-full shadow-lg border border-slate-200 pointer-events-none"
          style={{ zIndex: 10000 }}
        >
          {picked.lat.toFixed(6)}, {picked.lng.toFixed(6)}
        </div>
      )}
    </div>
  )

  return createPortal(content, document.body)
}
