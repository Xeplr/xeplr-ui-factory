import { useRef, useState } from 'react'
import { EDITORS } from './PropertyPanel.jsx'

// The block designers' shared fields (the email's and the Slack message's):
// a property panel's fields, and a box for words that may hold {{values}}.
// Presentation only.

export function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)
}

/**
 * Each field: its label, its editor, its help, and its problem right under it.
 * `editors` adds a designer's own field types ({ type: Component }, given
 * { id, field, value, values, onChange, errors }); `skip` names fields whose
 * problems are shown elsewhere (an email's subject, above the blocks).
 */
export function Fields({ fields, idBase, valueOf, errors, values, onChange, editors = {}, skip = [] }) {
  const shown = new Set()
  return (
    <div className="xeplr-factory-group">
      {fields.map((field) => {
        const errs = errors.filter((e) => e.field === field.path || e.field.startsWith(`${field.path.replace(/^props\./, '')}[`) || e.field === field.path.replace(/^props\./, ''))
        errs.forEach((e) => shown.add(e))
        const id = `xf-email-${idBase}-${field.path.replace(/\W+/g, '-')}`
        const value = valueOf(field.path)
        let editor
        const Own = editors[field.type]
        if (Own) {
          editor = <Own id={id} field={field} value={value} values={values} errors={errs} onChange={(v) => onChange(field.path, v)} />
        } else if (field.type === 'line' || field.type === 'words') {
          editor = <ValueText id={id} multiline={field.type === 'words'} value={value ?? ''} values={values} onChange={(v) => onChange(field.path, v)} label={field.label} />
        } else {
          const Editor = EDITORS[field.type === 'columnCount' ? 'select' : field.type] || EDITORS.text
          editor = <Editor id={id} field={field} value={value} onChange={(v) => onChange(field.path, v)} />
        }
        return (
          <div key={field.path} className={`xeplr-factory-prop${errs.length ? ' has-error' : ''}`}>
            {field.type !== 'toggle' && <label className="xeplr-factory-prop-label" htmlFor={id}>{field.label}</label>}
            {editor}
            {field.help && <div className="xeplr-factory-prop-help">{field.help}</div>}
            {errs.map((e, i) => <div key={i} className="xeplr-factory-prop-error">{e.message}</div>)}
          </div>
        )
      })}
      {errors.filter((e) => !shown.has(e) && !skip.includes(e.field)).map((e, i) => (
        <div key={i} className="xeplr-factory-prop-error">{e.message}</div>
      ))}
    </div>
  )
}

/**
 * A box for words that may hold {{values}}: typing {{ offers the values the
 * host fills at send time, right under the box. Enter or a click puts one in.
 */
export function ValueText({ id, value, values, onChange, multiline, rows = 5, placeholder, label }) {
  const ref = useRef(null)
  const [query, setQuery] = useState(null)       // the text typed after an open {{
  const [active, setActive] = useState(0)

  const matching = query === null ? [] : (values || []).filter((v) => {
    const q = query.toLowerCase()
    return v.name.toLowerCase().includes(q) || String(v.label || '').toLowerCase().includes(q)
  })
  // Typed after {{: the closest few. Opened by the button: every value.
  const offered = query ? matching.slice(0, 8) : matching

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
    onChange(before + after)
    setQuery(null)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(before.length, before.length) })
  }
  // NOBODY HAS TO KNOW ABOUT {{ (2026-12-12): the button puts it at the
  // caret and opens every value the host offers, to click one in.
  function openValues() {
    const el = ref.current
    if (!el) return
    const at = el.selectionStart == null ? el.value.length : el.selectionStart
    const next = el.value.slice(0, at) + '{{' + el.value.slice(at)
    onChange(next)
    setQuery('')
    setActive(0)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at + 2, at + 2) })
  }

  const Tag = multiline ? 'textarea' : 'input'
  return (
    <div className="xeplr-factory-email-value">
      <Tag
        ref={ref}
        id={id}
        className="xeplr-factory-prop-input"
        aria-label={id ? undefined : label}
        rows={multiline ? rows : undefined}
        type={multiline ? undefined : 'text'}
        value={value}
        placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value); look(e.target) }}
        onKeyUp={(e) => { if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) look(e.target) }}
        onClick={(e) => look(e.target)}
        onBlur={() => setTimeout(() => setQuery(null), 150)}
        onKeyDown={(e) => {
          if (!offered.length) return
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => (a + 1) % offered.length) }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => (a - 1 + offered.length) % offered.length) }
          else if (e.key === 'Enter') { e.preventDefault(); put(offered[active]) }
          else if (e.key === 'Escape') setQuery(null)
        }}
      />
      {(values || []).length > 0 && (
        <button type="button" className="xeplr-factory-email-insert" onMouseDown={(e) => e.preventDefault()} onClick={openValues}>
          ＋ Insert a value
        </button>
      )}
      {offered.length > 0 && (
        <ul className="xeplr-factory-email-values" role="listbox" aria-label="Values">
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
