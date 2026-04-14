import { useState, useEffect, useRef } from 'react'
import { addTag, removeTag, renameTag, searchTags } from '../api/photoApi'

const TAG_TYPES = [
  { value: 'CUSTOM', label: 'Custom',  color: 'bg-amber-100 text-amber-700 border-amber-200'      },
  { value: 'FACE',   label: 'Person',  color: 'bg-rose-100 text-rose-700 border-rose-200'         },
  { value: 'PLACE',  label: 'Place',   color: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  { value: 'CAMERA', label: 'Camera',  color: 'bg-sky-100 text-sky-700 border-sky-200'            },
]

const TYPE_META = {
  CUSTOM: { label: 'Custom',  pill: 'bg-amber-100 text-amber-700',       dot: 'bg-amber-400' },
  FACE:   { label: 'Person',  pill: 'bg-rose-100 text-rose-700',         dot: 'bg-rose-400'  },
  PLACE:  { label: 'Place',   pill: 'bg-emerald-100 text-emerald-700',   dot: 'bg-emerald-400' },
  CAMERA: { label: 'Camera',  pill: 'bg-sky-100 text-sky-700',           dot: 'bg-sky-400'   },
}

function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

export default function TagEditor({ photo, onPhotoUpdated }) {
  const [name, setName]           = useState('')
  const [tagType, setTagType]     = useState('CUSTOM')
  const [adding, setAdding]         = useState(false)
  const [error, setError]           = useState(null)
  const [removingId, setRemovingId] = useState(null)

  // Inline rename state — keyed by photo_tag id (pt.id)
  const [editingPtId, setEditingPtId]   = useState(null)  // pt.id being edited
  const [editingName, setEditingName]   = useState('')
  const [renamingId, setRenamingId]     = useState(null)   // pt.id currently saving
  const editInputRef                    = useRef(null)

  // Autocomplete state
  const [suggestions, setSuggestions] = useState([])  // flat list from API
  const [showDrop, setShowDrop]       = useState(false)
  const debouncedName                 = useDebounce(name, 280)
  const inputRef                      = useRef(null)
  const dropRef                       = useRef(null)

  const tags = photo.photoTags || []

  // ── Fetch suggestions whenever debounced query changes ──────────────────
  useEffect(() => {
    if (debouncedName.length < 2) { setSuggestions([]); setShowDrop(false); return }
    searchTags(debouncedName).then((results) => {
      setSuggestions(results)
      setShowDrop(results.length > 0)
    })
  }, [debouncedName])

  // ── Close dropdown on outside click ─────────────────────────────────────
  useEffect(() => {
    function handleClick(e) {
      if (dropRef.current && !dropRef.current.contains(e.target) &&
          inputRef.current && !inputRef.current.contains(e.target)) {
        setShowDrop(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  // ── Group suggestions by tagType ─────────────────────────────────────────
  const grouped = suggestions.reduce((acc, tag) => {
    if (!acc[tag.tagType]) acc[tag.tagType] = []
    acc[tag.tagType].push(tag)
    return acc
  }, {})

  // ── Select a suggestion ──────────────────────────────────────────────────
  function selectSuggestion(tag) {
    setName(tag.name)
    setTagType(tag.tagType)
    setShowDrop(false)
    inputRef.current?.focus()
  }

  // ── Add tag ───────────────────────────────────────────────────────────────
  async function handleAdd(e) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    setAdding(true)
    setError(null)
    setShowDrop(false)
    try {
      const updated = await addTag(photo.id, trimmed, tagType)
      onPhotoUpdated(updated)
      setName('')
      setSuggestions([])
    } catch (err) {
      setError(err.message)
    } finally {
      setAdding(false)
    }
  }

  // ── Focus the rename input when it mounts ────────────────────────────────
  useEffect(() => {
    if (editingPtId !== null) editInputRef.current?.focus()
  }, [editingPtId])

  // ── Start editing a tag ──────────────────────────────────────────────────
  function startEdit(pt) {
    setEditingPtId(pt.id)
    setEditingName(pt.tag.name)
    setError(null)
  }

  // ── Cancel editing ───────────────────────────────────────────────────────
  function cancelEdit() {
    setEditingPtId(null)
    setEditingName('')
  }

  // ── Save rename ───────────────────────────────────────────────────────────
  async function handleRename(pt) {
    const trimmed = editingName.trim()
    if (!trimmed || trimmed === pt.tag.name) { cancelEdit(); return }
    setRenamingId(pt.id)
    setError(null)
    try {
      const updatedTag = await renameTag(pt.tag.id, trimmed)
      // Optimistic: patch the photo object locally so the parent re-renders immediately
      const patchedPhoto = {
        ...photo,
        photoTags: photo.photoTags.map((p) =>
          p.id === pt.id ? { ...p, tag: { ...p.tag, name: updatedTag.name } } : p
        ),
      }
      onPhotoUpdated(patchedPhoto)
      cancelEdit()
    } catch (err) {
      setError(err.message)
    } finally {
      setRenamingId(null)
    }
  }

  // ── Remove tag ────────────────────────────────────────────────────────────
  async function handleRemove(photoTagId) {
    setRemovingId(photoTagId)
    setError(null)
    try {
      const updated = await removeTag(photo.id, photoTagId)
      onPhotoUpdated(updated)
    } catch (err) {
      setError(err.message)
    } finally {
      setRemovingId(null)
    }
  }

  const selectedTypeConfig = TAG_TYPES.find(t => t.value === tagType)

  return (
    <div>
      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Tags</p>

      {/* ── Existing tags ── */}
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {tags.map((pt) => {
            const meta        = TYPE_META[pt.tag.tagType] || TYPE_META.CUSTOM
            const isManual    = pt.tag.source === 'MANUAL'
            const isEditing   = editingPtId === pt.id
            const isSaving    = renamingId === pt.id

            // ── Inline edit mode ─────────────────────────────────────
            if (isEditing) {
              return (
                <span key={pt.id}
                  className={`inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${meta.pill} ring-2 ring-current ring-offset-1`}>
                  <input
                    ref={editInputRef}
                    value={editingName}
                    onChange={(e) => setEditingName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter')  { e.preventDefault(); handleRename(pt) }
                      if (e.key === 'Escape') { e.preventDefault(); cancelEdit() }
                    }}
                    onBlur={cancelEdit}
                    className="bg-transparent outline-none min-w-0 w-20 font-medium"
                    style={{ fontSize: 'inherit', color: 'inherit' }}
                  />
                  {isSaving && (
                    <svg className="w-3 h-3 animate-spin flex-shrink-0" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                    </svg>
                  )}
                </span>
              )
            }

            // ── Normal display mode ──────────────────────────────────
            return (
              <span key={pt.id}
                className={`group inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${meta.pill}`}>
                {pt.tag.name}

                {/* Pencil — shown on hover for all tags */}
                <button
                  onClick={() => startEdit(pt)}
                  className="ml-0.5 opacity-0 group-hover:opacity-60 hover:!opacity-100 transition-opacity"
                  title="Rename tag"
                >
                  <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                      d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 012.828 2.828L11.828 15.828a2 2 0 01-1.414.586H9v-2.414a2 2 0 01.586-1.414z"/>
                  </svg>
                </button>

                {/* Source indicator + remove button (shown for all tags) */}
                {!isManual && (
                  <span className="opacity-40 text-[10px]" title="Auto-detected">⚙</span>
                )}
                <button
                  onClick={() => handleRemove(pt.id)}
                  disabled={removingId === pt.id}
                  className="hover:opacity-70 transition-opacity disabled:opacity-40"
                  title={isManual ? 'Remove' : 'Remove auto-detected tag'}
                >
                  {removingId === pt.id
                    ? <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
                    : <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12"/></svg>
                  }
                </button>
              </span>
            )
          })}
        </div>
      )}

      {tags.length === 0 && (
        <p className="text-xs text-slate-400 mb-3">No tags yet.</p>
      )}

      {/* ── Add tag form ── */}
      <form onSubmit={handleAdd} className="space-y-2">

        {/* Type selector pills */}
        <div className="flex gap-1 flex-wrap">
          {TAG_TYPES.map((t) => (
            <button key={t.value} type="button" onClick={() => setTagType(t.value)}
              className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-all ${
                tagType === t.value
                  ? t.color + ' ring-2 ring-offset-1 ring-current'
                  : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
              }`}>
              {t.label}
            </button>
          ))}
        </div>

        {/* Input + dropdown */}
        <div className="relative">
          <div className="flex gap-2">
            <input
              ref={inputRef}
              type="text"
              value={name}
              onChange={(e) => { setName(e.target.value); if (e.target.value.length < 2) setShowDrop(false) }}
              onFocus={() => { if (suggestions.length > 0) setShowDrop(true) }}
              onKeyDown={(e) => { if (e.key === 'Escape') setShowDrop(false) }}
              placeholder={`Add ${selectedTypeConfig?.label.toLowerCase()} tag…`}
              className="flex-1 text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-300"
              autoComplete="off"
            />
            <button
              type="submit"
              disabled={adding || !name.trim()}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
            >
              {adding
                ? <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/></svg>
                : <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 4v16m8-8H4"/></svg>
              }
              Add
            </button>
          </div>

          {/* ── Autocomplete dropdown ── */}
          {showDrop && (
            <div
              ref={dropRef}
              className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden max-h-56 overflow-y-auto"
            >
              {Object.entries(grouped).map(([type, typeTags]) => {
                const meta = TYPE_META[type] || TYPE_META.CUSTOM
                return (
                  <div key={type}>
                    {/* Group header */}
                    <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border-b border-slate-100 sticky top-0">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${meta.dot}`} />
                      <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
                        {meta.label}
                      </span>
                    </div>

                    {/* Suggestions in this group */}
                    {typeTags.map((tag) => {
                      const alreadyOnPhoto = tags.some(
                        (pt) => pt.tag.name === tag.name && pt.tag.tagType === tag.tagType
                      )
                      return (
                        <button
                          key={`${tag.tagType}-${tag.name}`}
                          type="button"
                          disabled={alreadyOnPhoto}
                          onClick={() => selectSuggestion(tag)}
                          className={`w-full flex items-center justify-between px-3 py-2 text-xs text-left transition-colors ${
                            alreadyOnPhoto
                              ? 'text-slate-300 cursor-default'
                              : 'text-slate-700 hover:bg-primary-50 hover:text-primary-700'
                          }`}
                        >
                          <span>{tag.name}</span>
                          {alreadyOnPhoto && (
                            <span className="text-[10px] text-slate-300">already added</span>
                          )}
                          {!alreadyOnPhoto && type !== tagType && (
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${meta.pill}`}>
                              {meta.label}
                            </span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {error && <p className="text-xs text-rose-500">{error}</p>}
      </form>
    </div>
  )
}
