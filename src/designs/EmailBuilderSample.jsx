import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Palette from './Palette.jsx'
import { EDITORS } from './PropertyPanel.jsx'

// The email designer, drawn: name, subject and save on top, blocks on the
// left, the email itself in the middle (as a mail client will draw it, at a
// desktop width or a phone's), the selected block's settings on the right —
// or the email's own when nothing is selected. Presentation only: everything
// comes from useEmailBuilder.
//
// The middle is the REAL email HTML (emailHtml's draft) in a frame, not a
// drawing of it: what you click is what will be sent. A click on a block
// selects it; links in it do not navigate. The frame runs no scripts
// (sandbox without allow-scripts); this page writes the email into it.

const STATUS = {
  idle: '',
  unsaved: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'Saved',
  invalid: 'Fix the problems to save',
  error: 'Not saved'
}

const PHONE_WIDTH = 375

export default function EmailBuilderSample({ ctrl, className, style }) {
  const { document: doc } = ctrl
  const problems = ctrl.validation.errors

  // Closing the tab with unsaved work: the browser's own question, only then.
  useEffect(() => {
    if (!ctrl.dirty) return undefined
    function ask(e) { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [ctrl.dirty])

  const firstProblemBlock = Object.keys(ctrl.errorsByBlock).find((k) => k !== '_email')

  return (
    <div className={'xeplr-factory-builder xeplr-factory-email-builder' + (className ? ' ' + className : '')} style={style}>
      <header className="xeplr-factory-bar">
        <input
          className="xeplr-factory-name"
          value={doc.name || ''}
          onChange={(e) => ctrl.setEmail('name', e.target.value)}
          placeholder="Email name, e.g. Win-back, first mail"
          aria-label="Email name"
        />
        <div className={`xeplr-factory-bar-status xeplr-factory-bar-status--${ctrl.status}`} role="status" aria-live="polite">
          {ctrl.status === 'error' ? `Not saved — ${ctrl.saveError}` : STATUS[ctrl.status]}
        </div>
        {problems.length > 0 && (
          <button
            type="button"
            className="xeplr-factory-problems"
            title={problems.map((x) => x.message).join('\n')}
            onClick={() => ctrl.select(firstProblemBlock || null)}
          >
            {problems.length} problem{problems.length === 1 ? '' : 's'}
          </button>
        )}
        {ctrl.testResult && (
          <span className={ctrl.testResult.ok ? 'xeplr-factory-email-test-ok' : 'xeplr-factory-email-test-error'} role="status">{ctrl.testResult.message}</span>
        )}
        {ctrl.canSendTest && (
          <button type="button" className="xeplr-factory-secondary" onClick={ctrl.sendTest} disabled={ctrl.testing || !ctrl.validation.ok} title={ctrl.validation.ok ? 'Send this email to yourself' : 'Fix the problems first'}>
            {ctrl.testing ? 'Sending…' : 'Send me a test'}
          </button>
        )}
        {(ctrl.dirty || ctrl.status === 'error') && (
          <button
            type="button"
            className="xeplr-factory-primary"
            onClick={ctrl.save}
            disabled={ctrl.saving || !ctrl.validation.ok}
            title={ctrl.validation.ok ? 'Save this email' : 'Fix the problems first'}
          >
            {ctrl.status === 'error' ? 'Try saving again' : ctrl.saving ? 'Saving…' : 'Save'}
          </button>
        )}
      </header>

      <div className="xeplr-factory-email-lines">
        <label className="xeplr-factory-email-line">
          <span>Subject</span>
          <ValueText value={doc.subject || ''} values={ctrl.values} onChange={(v) => ctrl.setEmail('subject', v)} placeholder="What people see in their inbox" label="Subject" />
        </label>
        <label className="xeplr-factory-email-line">
          <span>Preview line</span>
          <ValueText value={doc.preheader || ''} values={ctrl.values} onChange={(v) => ctrl.setEmail('preheader', v)} placeholder="Optional: the grey line after the subject in an inbox" label="Preview line" />
        </label>
        {(ctrl.errorsByBlock._email || []).filter((e) => e.field === 'subject' || e.field === 'preheader').map((e, i) => (
          <div key={i} className="xeplr-factory-prop-error">{e.field === 'subject' ? 'Subject' : 'Preview line'} {e.message}</div>
        ))}
      </div>

      <div className="xeplr-factory-email-body">
        <Palette
          label="Blocks"
          draggable={false}
          groups={ctrl.groups.map((g) => ({ title: g.group, controls: g.types.map((t) => ({ ...t, icon: `email-${t.type}` })) }))}
          onAdd={(type) => ctrl.addBlock(type)}
          hint={(c) => `Add ${c.label.toLowerCase()} ${ctrl.selected ? 'after the selected block' : 'at the end'}`}
        />

        <section className="xeplr-factory-email-stage" aria-label="The email">
          <div className="xeplr-factory-email-views" role="group" aria-label="Show it as">
            <button type="button" aria-pressed={ctrl.view === 'desktop'} onClick={() => ctrl.setView('desktop')}>Desktop</button>
            <button type="button" aria-pressed={ctrl.view === 'phone'} onClick={() => ctrl.setView('phone')}>Phone</button>
          </div>
          <EmailFrame
            html={ctrl.preview.html}
            selectedId={ctrl.selectedBlock ? ctrl.selectedBlock.id : null}
            width={ctrl.view === 'phone' ? PHONE_WIDTH : null}
            onSelect={ctrl.select}
          />
          {!doc.blocks.length && <p className="xeplr-factory-email-empty">Add a block from the left to start — a heading, some text, a button.</p>}
        </section>

        <EmailPanel ctrl={ctrl} />
      </div>
    </div>
  )
}

/** The email in a frame: its own document, so the email's styles and the app's never meet. */
function EmailFrame({ html, selectedId, width, onSelect }) {
  const ref = useRef(null)
  const [height, setHeight] = useState(400)
  const onSelectRef = useRef(onSelect); onSelectRef.current = onSelect

  // Where the selection shows. Only in the designer's copy: the sent email
  // never carries this.
  const marked = html.replace('</head>', `<style>
    [data-block] { cursor: pointer; }
    [data-block]:hover { outline: 1px dashed #93c5fd; outline-offset: -1px; }
    ${selectedId ? `[data-block="${String(selectedId).replace(/"/g, '')}"] { outline: 2px solid #2563eb !important; outline-offset: -2px; }` : ''}
  </style></head>`)

  // Written INTO the frame on every change rather than handed in as srcDoc:
  // srcDoc reloads the frame, which blanks it for a moment after each key.
  useLayoutEffect(() => {
    const frame = ref.current
    const d = frame && frame.contentDocument
    if (!d) return
    d.open()
    d.write(marked)
    d.close()
    const fit = () => setHeight(Math.max(d.documentElement.scrollHeight, 200))
    d.addEventListener('click', (e) => {
      e.preventDefault()
      const hit = e.target.closest && e.target.closest('[data-block]')
      onSelectRef.current(hit ? hit.getAttribute('data-block') : null)
    })
    d.addEventListener('load', fit, true)          // a picture arriving changes the height
    fit()
  }, [marked, width])

  return (
    <div className="xeplr-factory-email-frame-wrap" style={width ? { width: `${width}px` } : undefined}>
      <iframe
        ref={ref}
        className="xeplr-factory-email-frame"
        title="The email"
        sandbox="allow-same-origin"
        style={{ height: `${height}px` }}
      />
    </div>
  )
}

/** The selected block's settings, or the email's own when none is selected. */
function EmailPanel({ ctrl }) {
  const block = ctrl.selectedBlock
  const def = ctrl.selectedDef
  if (!block || !def) {
    const errs = ctrl.errorsByBlock._email || []
    return (
      <aside className="xeplr-factory-panel" aria-label="Email settings">
        <header className="xeplr-factory-panel-head"><span className="xeplr-factory-panel-type">Email</span></header>
        <p className="xeplr-factory-prop-help">Click a block in the email to change it. These apply to the whole email.</p>
        <Fields fields={ctrl.settings} idBase="email" valueOf={(path) => getPath(ctrl.document, path)} errors={errs} values={ctrl.values} onChange={(path, v) => ctrl.setEmail(path, v)} />
      </aside>
    )
  }
  const errs = ctrl.errorsByBlock[block.id] || []
  const where = ctrl.selected
  return (
    <aside className="xeplr-factory-panel" aria-label={`${def.label} settings`}>
      <header className="xeplr-factory-panel-head">
        <span className="xeplr-factory-panel-type">{def.label}</span>
        <span className="xeplr-factory-email-tools">
          <button type="button" className="xeplr-factory-link" aria-label="Move up" title="Move up" disabled={where.index === 0} onClick={() => ctrl.moveBlock(block.id, -1)}>↑</button>
          <button type="button" className="xeplr-factory-link" aria-label="Move down" title="Move down" disabled={where.index === where.list.length - 1} onClick={() => ctrl.moveBlock(block.id, 1)}>↓</button>
          <button type="button" className="xeplr-factory-link" onClick={() => ctrl.copy(block.id)}>Copy</button>
          <button type="button" className="xeplr-factory-link-danger" onClick={() => ctrl.remove(block.id)}>Delete</button>
        </span>
      </header>
      {where.parentId && (
        <button type="button" className="xeplr-factory-link xeplr-factory-email-up" onClick={() => ctrl.select(where.parentId)}>← In column {where.column + 1} of the columns</button>
      )}
      <Fields fields={def.properties || []} idBase={block.id} valueOf={(path) => ctrl.valueOf(block, path)} errors={errs} values={ctrl.values} onChange={(path, v) => ctrl.setProperty(block.id, path, v)} />
      {def.container && (
        <div className="xeplr-factory-group">
          {(block.props.columns || []).map((c, i) => (
            <div key={i} className="xeplr-factory-prop">
              <label className="xeplr-factory-prop-label" htmlFor={`xf-email-${block.id}-add-${i}`}>Column {i + 1} · {c.blocks.length} block{c.blocks.length === 1 ? '' : 's'}</label>
              <select
                id={`xf-email-${block.id}-add-${i}`}
                className="xeplr-factory-prop-input"
                value=""
                onChange={(e) => { if (e.target.value) ctrl.addBlock(e.target.value, { into: { id: block.id, column: i } }) }}
              >
                <option value="">Add to this column…</option>
                {ctrl.groups.flatMap((g) => g.types).filter((t) => !ctrl.blocks[t.type].container).map((t) => <option key={t.type} value={t.type}>{t.label}</option>)}
              </select>
            </div>
          ))}
        </div>
      )}
    </aside>
  )
}

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj)
}

/** Each field: its label, its editor, its help, and its problem right under it. */
function Fields({ fields, idBase, valueOf, errors, values, onChange }) {
  const shown = new Set()
  return (
    <div className="xeplr-factory-group">
      {fields.map((field) => {
        const errs = errors.filter((e) => e.field === field.path)
        errs.forEach((e) => shown.add(e))
        const id = `xf-email-${idBase}-${field.path.replace(/\W+/g, '-')}`
        const value = valueOf(field.path)
        let editor
        if (field.type === 'line' || field.type === 'words') {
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
      {errors.filter((e) => !shown.has(e) && e.field !== 'subject' && e.field !== 'preheader').map((e, i) => (
        <div key={i} className="xeplr-factory-prop-error">{e.message}</div>
      ))}
    </div>
  )
}

/**
 * A box for words that may hold {{values}}: typing {{ offers the values the
 * host fills at send time, right under the box. Enter or a click puts one in.
 */
function ValueText({ id, value, values, onChange, multiline, placeholder, label }) {
  const ref = useRef(null)
  const [query, setQuery] = useState(null)       // the text typed after an open {{
  const [active, setActive] = useState(0)

  const offered = query === null ? [] : (values || []).filter((v) => {
    const q = query.toLowerCase()
    return v.name.toLowerCase().includes(q) || String(v.label || '').toLowerCase().includes(q)
  }).slice(0, 8)

  function look(el) {
    const before = el.value.slice(0, el.selectionStart)
    const m = /\{\{\s*([\w.]*)$/.exec(before)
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

  const Tag = multiline ? 'textarea' : 'input'
  return (
    <div className="xeplr-factory-email-value">
      <Tag
        ref={ref}
        id={id}
        className="xeplr-factory-prop-input"
        aria-label={id ? undefined : label}
        rows={multiline ? 5 : undefined}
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
