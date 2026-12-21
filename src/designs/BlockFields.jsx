import { useRef, useState } from 'react'
import { EDITORS } from './PropertyPanel.jsx'
import { ROW_FORMATS } from '../email.js'
import { ValueText } from './ValueText.jsx'

// A TABLE OF ROWS' OWN EDITORS. The host offers its lists among `values`,
// each { name, label, list: true, columns: [names] } (a workflow: its earlier
// steps' rows) — picked here, never typed.
const FORMAT_LABELS = { text: 'As it is', number: 'Number', decimal: 'Number, 2 decimals', date: 'Date' }

function RowsSource({ id, value, values, onChange }) {
  const lists = (values || []).filter((v) => v.list)
  if (!lists.length) return <div className="xeplr-factory-prop-help" id={id}>No list of rows is offered here: open this email from a workflow step that has rows before it.</div>
  return (
    <select id={id} className="xeplr-factory-prop-input" value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose the rows…</option>
      {lists.map((l) => <option key={l.name} value={l.name}>{l.label || l.name}</option>)}
    </select>
  )
}

function RowsColumns({ id, value, values, valueOf, onChange }) {
  const source = valueOf ? valueOf('props.source') : ''
  const list = (values || []).find((v) => v.list && v.name === source)
  const chosen = Array.isArray(value) ? value : []
  if (!list) return <div className="xeplr-factory-prop-help" id={id}>Choose the rows first: their columns show here.</div>
  const names = (list.columns || []).concat(chosen.map((c) => c.key).filter((k) => !(list.columns || []).includes(k)))
  const byKey = {}
  chosen.forEach((c) => { byKey[c.key] = c })
  // In the list's own order, only the ticked ones kept.
  const save = (next) => onChange(names.filter((k) => next[k]).map((k) => next[k]))
  const set = (key, patch) => {
    const next = { ...byKey }
    next[key] = patch === null ? undefined : { key, ...(byKey[key] || {}), ...patch }
    save(next)
  }
  return (
    <div className="xeplr-factory-rows-cols" id={id} role="group" aria-label="Columns">
      {names.map((k) => {
        const on = Boolean(byKey[k])
        return (
          <div key={k} className={`xeplr-factory-rows-col${on ? ' is-on' : ''}`}>
            <label className="xeplr-factory-rows-tick">
              <input type="checkbox" checked={on} onChange={(e) => set(k, e.target.checked ? { label: byKey[k]?.label || k } : null)} />
              <code>{k}</code>
            </label>
            {on && (
              <>
                <input className="xeplr-factory-prop-input" aria-label={`Heading for ${k}`} value={byKey[k].label ?? ''} placeholder={k}
                  onChange={(e) => set(k, { label: e.target.value })} />
                <select className="xeplr-factory-prop-input" aria-label={`How ${k} is shown`} value={byKey[k].format || 'text'}
                  onChange={(e) => set(k, { format: e.target.value })}>
                  {ROW_FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABELS[f]}</option>)}
                </select>
              </>
            )}
          </div>
        )
      })}
    </div>
  )
}

const OWN_EDITORS = { rowsSource: RowsSource, rowsColumns: RowsColumns }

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
        const Own = editors[field.type] || OWN_EDITORS[field.type]
        if (Own) {
          editor = <Own id={id} field={field} value={value} values={values} valueOf={valueOf} errors={errs} onChange={(v) => onChange(field.path, v)} />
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

// The {{values}} box lives in ValueText.jsx: screens' text fields use it too.
export { ValueText }
