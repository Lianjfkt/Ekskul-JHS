import { useState, useRef, useEffect } from 'react'
import { Check, X, Pencil, Loader2 } from 'lucide-react'

/**
 * InlineEditCell: Click-to-edit table cell for text, number, or select fields.
 * - Click or press Enter/Space on the cell to enter edit mode.
 * - Press Enter to save (for text/number) or Escape to cancel.
 * - For select, changing option saves immediately.
 */
export function InlineEditCell({
  value,
  onSave,
  type = 'text', // 'text' | 'number' | 'select'
  options = [], // [{ value, label }] for select
  placeholder = '-',
  disabled = false,
  className = '',
  displayClassName = '',
  renderDisplay,
  ariaLabel = 'Edit nilai',
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(value ?? '')
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    setDraft(value ?? '')
  }, [value])

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus()
      if (type !== 'select' && typeof inputRef.current.select === 'function') {
        inputRef.current.select()
      }
    }
  }, [isEditing, type])

  const commitSave = async (nextVal) => {
    const trimmed = typeof nextVal === 'string' ? nextVal.trim() : nextVal
    if (trimmed === (value ?? '')) {
      setIsEditing(false)
      return
    }
    setSaving(true)
    try {
      await onSave(trimmed)
      setIsEditing(false)
      setJustSaved(true)
      setTimeout(() => setJustSaved(false), 1200)
    } catch {
      // Keep edit open or revert on error; caller handles toast/errorMsg
      setDraft(value ?? '')
      setIsEditing(false)
    } finally {
      setSaving(false)
    }
  }

  const cancelEdit = () => {
    setDraft(value ?? '')
    setIsEditing(false)
  }

  if (disabled) {
    return (
      <span className={displayClassName}>
        {renderDisplay ? renderDisplay(value) : (value || placeholder)}
      </span>
    )
  }

  if (isEditing) {
    if (type === 'select') {
      return (
        <div className={`inline-flex items-center gap-1 ${className}`}>
          <select
            ref={inputRef}
            value={draft}
            disabled={saving}
            aria-label={ariaLabel}
            onChange={(e) => {
              const next = e.target.value
              setDraft(next)
              commitSave(next)
            }}
            onBlur={() => setIsEditing(false)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') cancelEdit()
            }}
            className="h-8 px-2 bg-pixel-navy border-2 border-pixel-blue text-pixel-white font-retro text-base rounded-none focus:outline-none"
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} className="bg-pixel-panel text-pixel-white">
                {opt.label}
              </option>
            ))}
          </select>
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin text-pixel-blue" />}
        </div>
      )
    }

    return (
      <div className={`inline-flex items-center gap-1 ${className}`}>
        <input
          ref={inputRef}
          type={type}
          value={draft}
          disabled={saving}
          aria-label={ariaLabel}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commitSave(draft)
            } else if (e.key === 'Escape') {
              e.preventDefault()
              cancelEdit()
            }
          }}
          className="h-8 w-full min-w-[100px] px-2 bg-pixel-navy border-2 border-pixel-blue text-pixel-white font-retro text-base rounded-none focus:outline-none"
        />
        <button
          type="button"
          disabled={saving}
          onClick={() => commitSave(draft)}
          aria-label="Simpan"
          className="p-1 bg-pixel-green/20 border border-pixel-green/60 text-pixel-green hover:bg-pixel-green/30"
        >
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={cancelEdit}
          aria-label="Batal"
          className="p-1 bg-pixel-red/20 border border-pixel-red/60 text-pixel-red hover:bg-pixel-red/30"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() => setIsEditing(true)}
      title="Klik untuk edit langsung"
      aria-label={`${ariaLabel}: ${value || placeholder}. Klik untuk edit`}
      className={`group inline-flex items-center gap-1.5 text-left px-1.5 py-0.5 -mx-1.5 border border-transparent hover:border-pixel-blue/50 hover:bg-pixel-navy/60 transition-colors ${
        justSaved ? 'border-pixel-green/70 bg-pixel-green/10' : ''
      } ${displayClassName}`}
    >
      <span className="truncate">
        {renderDisplay ? renderDisplay(value) : (value || <span className="text-pixel-lavender/50 italic">{placeholder}</span>)}
      </span>
      {justSaved ? (
        <Check className="w-3 h-3 text-pixel-green shrink-0" />
      ) : (
        <Pencil className="w-3 h-3 text-pixel-blue opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 shrink-0 transition-opacity" />
      )}
    </button>
  )
}

