import { useLayoutEffect, useRef, useState, useEffect } from 'react'
import { valueListPlace } from '../valueList.js'

/**
 * A box for words that may hold {{values}}: typing {{ offers the values the
 * host fills at send time, right under the box. Enter or a click puts one in.
 * The message designers' box, and a screen's text field with insertValues
 * (ControlView): `values` [{ name, label }], `className` its look,
 * `inputProps` the field's id/name/aria/disabled.
 */
export function ValueText({ id, value, values, onChange, multiline, rows = 5, placeholder, label, className = 'xeplr-factory-prop-input', wrapClassName = '', inputProps, onBlur }) {
  const ref = useRef(null)
  // Where the caret goes once the box shows the new words — set right after
  // React writes them, before anything else typed can land (a frame later
  // was too late: fast typing went in at the old place).
  const caret = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (caret.current === null || !el) return
    el.focus()
    el.setSelectionRange(caret.current, caret.current)
    caret.current = null
  }, [value])
  const [query, setQuery] = useState(null)       // the text typed after an open {{
  const [active, setActive] = useState(0)

  const matching = query === null ? [] : (values || []).filter((v) => !v.list).filter((v) => {
    const q = query.toLowerCase()
    return v.name.toLowerCase().includes(q) || String(v.label || '').toLowerCase().includes(q)
  })
  // Typed after {{: the closest ones. Opened by the button: every value.
  const offered = query ? matching.slice(0, 20) : matching

  function look(el) {
    const before = el.value.slice(0, el.selectionStart)
    const m = /\{\{\s*([\w.-]*)$/.exec(before)
    setQuery(m ? m[1] : null)
    setActive(0)
  }
  function put(v) {
    const el = ref.current
    const at = el.selectionStart
    const before = el.value.slice(0, at).replace(/\{\{\s*[\w.]*$/, `{{${v.name}}}`)
    const after = el.value.slice(at).replace(/^[\w.]*\s*\}\}/, '')
    caret.current = before.length
    onChange(before + after)
    setQuery(null)
  }
  // NOBODY HAS TO KNOW ABOUT {{ (2026-12-12): the button puts it at the
  // caret and opens every value the host offers, to click one in.
  function openValues() {
    const el = ref.current
    if (!el) return
    const at = el.selectionStart == null ? el.value.length : el.selectionStart
    const next = el.value.slice(0, at) + '{{' + el.value.slice(at)
    caret.current = at + 2
    onChange(next)
    setQuery('')
    setActive(0)
  }

  // WHERE THE LIST GOES: over everything, under the box (above it when the
  // window has no room below) — never cut off by a popup it opens in.
  const open = offered.length > 0
  const [place, setPlace] = useState(null)
  useEffect(() => {
    if (!open) { setPlace(null); return undefined }
    const measure = () => { const el = ref.current; if (el && typeof window !== 'undefined') setPlace(valueListPlace(el.getBoundingClientRect(), window.innerHeight)) }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => { window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true) }
  }, [open])

  const Tag = multiline ? 'textarea' : 'input'
  return (
    <div className={'xeplr-factory-email-value' + (wrapClassName ? ' ' + wrapClassName : '')}>
      <Tag
        ref={ref}
        id={id}
        className={className}
        {...(inputProps || {})}
        aria-label={id ? undefined : label}
        rows={multiline ? rows : undefined}
        type={multiline ? undefined : 'text'}
        value={value}
        placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value); look(e.target) }}
        onKeyUp={(e) => { if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) look(e.target) }}
        onClick={(e) => look(e.target)}
        onBlur={(e) => { setTimeout(() => setQuery(null), 150); if (onBlur) onBlur(e) }}
        onKeyDown={(e) => {
          if (!offered.length) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % offered.length) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + offered.length) % offered.length) }
          else if (e.key === 'Enter') { e.preventDefault(); put(offered[active]) }
          else if (e.key === 'Escape') setQuery(null)
        }}
      />
      {(values || []).some((v) => !v.list) && !(inputProps && inputProps.disabled) && (
        <button type="button" className="xeplr-factory-email-insert" onMouseDown={(e) => e.preventDefault()} onClick={openValues}>
          ＋ Insert a value
        </button>
      )}
      {offered.length > 0 && (
        <ul className="xeplr-factory-email-values" role="listbox" aria-label="Values" style={place || undefined}>
          {offered.map((v, i) => (
            <li key={v.name} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); put(v) }}>
              <code>{`{{${v.name}}}`}</code>{v.label && <span>{v.label}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
