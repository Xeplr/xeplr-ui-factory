import { useEffect, useRef, useState } from 'react'
import { tableColumns, LABEL_PRESETS } from '../controls.js'
import { stepsOf } from '../document.js'
import { addTag, removeTag, setTagQty, tagLimit, suggestionForCode, missMessage } from '../suggest.js'
import { webScanSupported, scanLoop } from '../webScan.js'
import { scanCodeOnWeb } from './WebScanner.jsx'
import ListView from './ListView.jsx'
import ButtonsView from './ButtonsView.jsx'
import FeedView from './FeedView.jsx'
import DetailsView from './DetailsView.jsx'
import TilesView from './TilesView.jsx'
import RecorderView from './RecorderView.jsx'
import FileField from './FileField.jsx'
import { fieldStyle, labelStyle, boxStyle } from './styles.js'
import { ADD_NEW_VALUE } from '../addNew.js'
import { readText, READ_AS_TEXT } from '../values.js'
import { optionsSourceOf } from '../dependent.js'
import { ValueText } from './ValueText.jsx'

// How each control LOOKS — the one renderer, used both on the builder's
// canvas (mode 'design': inert, so a press drags it) and on a live screen
// (mode 'live'). Sharing it is what makes the builder honest: what you place is
// what the form shows, fonts and colours included.
//
// Presentation only. Values, options, errors and list data arrive as props.

const ids = (node) => `xeplr-factory-${node.id}`

export default function ControlView({ node, mode = 'live', value, error, options, onChange, onBlur, disabled, readOnly, list, upload, readFile, stepper, subform, rows, buttons, feed, details, tiles, recording, suggest, onPick, addNew, fold }) {
  const View = VIEWS[node.type]
  if (!View) {
    return <div className="xeplr-factory-unknown">Unknown control “{node.type}”</div>
  }
  const design = mode === 'design'
  // READ-ONLY (FactoryScreen `readOnly`): a value is words under its label,
  // not a box that looks typeable and is not. Files and tables keep their own
  // view, disabled — a file can still be opened.
  if (readOnly && !design && READ_AS_TEXT.includes(node.type)) {
    return <ReadView node={node} p={node.props || {}} value={value} options={options} />
  }
  return (
    <View
      node={node}
      p={node.props || {}}
      fold={design ? null : fold}
      design={design}
      value={value}
      error={design ? null : error}
      options={options || { loading: false, items: [], error: null }}
      onChange={onChange || (() => {})}
      onBlur={onBlur || (() => {})}
      disabled={design || disabled}
      readOnly={!design && Boolean(readOnly)}
      list={list}
      upload={upload}
      readFile={readFile}
      stepper={stepper}
      subform={subform}
      rows={rows}
      buttons={buttons}
      feed={feed}
      details={details}
      tiles={tiles}
      recording={recording}
      suggest={suggest}
      onPick={onPick}
      addNew={design ? null : addNew}
    />
  )
}

function ReadView({ node, p, value, options }) {
  const text = readText(node, value, options && options.items)
  return (
    <div className="xeplr-factory-field xeplr-factory-field--read" style={fieldStyle(p.style)}>
      <span className="xeplr-factory-label" id={`${ids(node)}-label`} style={labelStyle(p.style)}>{p.label}</span>
      <div className={'xeplr-factory-read' + (node.type === 'textarea' ? ' xeplr-factory-read--long' : '')} aria-labelledby={`${ids(node)}-label`}>{text}</div>
    </div>
  )
}

function Field({ node, p, error, children, inline }) {
  return (
    <div className={`xeplr-factory-field${inline ? ' xeplr-factory-field--inline' : ''}${error ? ' has-error' : ''}`} style={fieldStyle(p.style)}>
      {!inline && (
        <label className="xeplr-factory-label" id={`${ids(node)}-label`} htmlFor={ids(node)} style={labelStyle(p.style)}>
          {p.label}{p.required && <span className="xeplr-factory-required" aria-hidden="true"> *</span>}
        </label>
      )}
      {children}
      {error && <div className="xeplr-factory-error" id={`${ids(node)}-error`} role="alert">{error}</div>}
    </div>
  )
}

function inputProps(node, p, error, disabled, onBlur) {
  return {
    id: ids(node),
    name: p.name,
    disabled,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${ids(node)}-error` : undefined,
    'aria-required': p.required ? true : undefined,
    tabIndex: disabled ? -1 : undefined,
    onBlur,
    style: boxStyle(p.style)
  }
}

// What each keyboard setting makes the box: its type (the phone keyboard) and
// what the browser's autofill offers.
const TEXT_INPUT = {
  email: { type: 'email', autoComplete: 'email', inputMode: 'email' },
  tel: { type: 'tel', autoComplete: 'tel', inputMode: 'tel' },
  url: { type: 'url', autoComplete: 'url', inputMode: 'url' }
}

/**
 * AN IDENTIFIER — the number or code this record is known by.
 *
 * Never typed, either way, so there is nothing to type into. What differs is
 * whether it is on the form at all:
 *
 *   code   shown. This is the one people quote to each other, so they need to
 *          see it — read-only, because changing it later breaks every quote.
 *   auto   NOT SHOWN on a live form. The database assigns it as the row is
 *          inserted, so on a new record there is nothing to show but an empty
 *          box, and an empty box that never fills in is a question the form
 *          appears to be asking and is not. Once the row exists it is worth
 *          seeing, so a saved record shows it.
 *
 * On the DESIGN canvas both are drawn, or there would be nothing to select
 * and nothing to configure.
 */
function IdView({ node, p, value, design }) {
  const counted = p.idKind === 'auto'
  if (counted && !design && (value === undefined || value === null || value === '')) return null

  return (
    <Field node={node} p={p}>
      <input
        className="xeplr-factory-input"
        type="text"
        value={value ?? ''}
        readOnly
        disabled
        placeholder={counted ? 'Numbered when saved' : 'Given when saved'}
      />
    </Field>
  )
}

/**
 * WORDS WITH {{values}} (insertValues): the message designers' box — typing
 * {{ offers the values the field's function gives, "＋ Insert a value" opens
 * them all. Plain words are kept as typed: "CheckOutDrop", or
 * "{{first_name}} {{last_name}}".
 */
function ValueTextView({ node, p, value, error, onChange, onBlur, disabled, options, multiline }) {
  const items = (options && options.items) || []
  const values = items.map((o) => ({ name: String(o.id), label: o.name === undefined || o.name === null || String(o.name) === String(o.id) ? '' : String(o.name) }))
  return (
    <Field node={node} p={p} error={error}>
      <ValueText
        value={value ?? ''}
        values={values}
        onChange={onChange}
        multiline={multiline}
        placeholder={p.placeholder || ''}
        className={'xeplr-factory-input' + (multiline ? ' xeplr-factory-textarea' : '')}
        wrapClassName={'xeplr-factory-value-text' + (multiline ? ' xeplr-factory-value-text--long' : '')}
        inputProps={{ ...inputProps(node, p, error, disabled, undefined), maxLength: p.validation && p.validation.maxLength }}
        onBlur={onBlur}
      />
      {options && options.error && <div className="xeplr-factory-hint" role="status">{options.error}</div>}
    </Field>
  )
}

function TextView(props) {
  const { node, p, value, error, onChange, onBlur, disabled } = props
  if (optionsSourceOf(node)) return <ValueTextView {...props} />
  const kind = TEXT_INPUT[p.inputType] || { type: 'text' }
  return (
    <Field node={node} p={p} error={error}>
      <input
        className="xeplr-factory-input"
        {...kind}
        placeholder={p.placeholder || ''}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        {...inputProps(node, p, error, disabled, onBlur)}
      />
    </Field>
  )
}

/** How long typing pauses before an autocomplete asks. */
const SUGGEST_PAUSE_MS = 250

/**
 * TEXT WITH SUGGESTIONS (suggest.js). Typing asks `suggest(q)` after a pause;
 * the answer drops down under the box — a picture, the name, a line under it.
 * A click, or Enter on the highlighted one, picks it (`onPick`), which also
 * fills the fields it names. Whatever is typed is kept either way.
 */
function AutocompleteView(props) {
  return props.p.multiple ? <TagsView {...props} /> : <SingleAutocompleteView {...props} />
}

/**
 * Suggestions for what was typed, asked after a pause (both modes): the list
 * shown, which is highlighted, and the keys that move through it.
 */
function useSuggestions({ suggest, design }) {
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [loading, setLoading] = useState(false)
  const [asked, setAsked] = useState(null)
  const asking = useRef(0)
  useEffect(() => {
    if (design || asked === null || !suggest) return undefined
    const t = setTimeout(() => {
      const mine = ++asking.current
      setLoading(true)
      Promise.resolve(suggest(asked))
        .then((list) => { if (mine === asking.current) { setItems(list || []); setActive(-1); setOpen(true) } })
        .catch(() => { if (mine === asking.current) setItems([]) })
        .finally(() => { if (mine === asking.current) setLoading(false) })
    }, SUGGEST_PAUSE_MS)
    return () => clearTimeout(t)
  }, [asked, suggest, design])
  const close = () => { asking.current += 1; setOpen(false); setItems([]); setLoading(false) }
  return { items, open, setOpen, active, setActive, loading, asked, setAsked, close }
}

/**
 * SCAN WITH THE CAMERA (`scan: true`) — a Scan button beside the box, where
 * the page may open a camera (webScanSupported): the code read is looked up as
 * if typed and the suggestion with that code is taken; a field of several
 * opens the camera again for the next. What it did shows under the box.
 */
function useWebScan({ p, suggest, design, disabled }) {
  const [said, setSaid] = useState(null)
  const [busy, setBusy] = useState(false)
  const can = Boolean(p.scan && suggest && !design && webScanSupported())
  const run = async (take, opts) => {
    setSaid(null)
    setBusy(true)
    try {
      await scanLoop({
        scanCode: scanCodeOnWeb, lookup: (code) => suggest(code), match: suggestionForCode,
        take, say: setSaid, miss: (code) => missMessage(p.scanMiss, code), title: p.label || 'Scan',
        many: opts && opts.many, full: opts && opts.full
      })
    } finally { setBusy(false) }
  }
  const button = (onClick) => can && (
    <button type="button" className="xeplr-factory-secondary xeplr-factory-scan-button" onClick={onClick} disabled={disabled || busy}
      aria-label={`Scan ${p.label || 'a code'} with the camera`}>Scan</button>
  )
  const note = said && <span className={said.bad ? 'xeplr-factory-error-inline' : 'xeplr-factory-hint'} role={said.bad ? 'alert' : 'status'}>{said.text}</span>
  return { button, note, run }
}

/** The drop-down under the box: a picture, the name, a line under it. */
function SuggestionList({ listId, s: sg, onPick, none, adds, onAdd }) {
  const more = adds || []
  return (
    <ul className="xeplr-factory-autocomplete-list" id={listId} role="listbox">
      {sg.items.length || (more.length && sg.asked === null)
        ? sg.items.map((s, i) => (
          <li
            key={`${s.value}-${i}`}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === sg.active}
            className={'xeplr-factory-autocomplete-item' + (i === sg.active ? ' is-active' : '')}
            onMouseDown={(e) => { e.preventDefault(); onPick(s) }}
          >
            {s.image && <img className="xeplr-factory-autocomplete-image" src={s.image} alt="" loading="lazy" />}
            <span className="xeplr-factory-autocomplete-text">
              <span className="xeplr-factory-autocomplete-label">{s.label || s.value}</span>
              {s.sub && <span className="xeplr-factory-autocomplete-sub">{s.sub}</span>}
            </span>
          </li>
        ))
        : <li className="xeplr-factory-autocomplete-none">{none}</li>}
      {/* "＋ New…" (addNew.js): add one in a popup; once saved it is picked. */}
      {more.map((a, j) => {
        const i = sg.items.length + j
        return (
          <li
            key={a.key}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={i === sg.active}
            className={'xeplr-factory-autocomplete-item xeplr-factory-add-new' + (i === sg.active ? ' is-active' : '')}
            onMouseDown={(e) => { e.preventDefault(); onAdd(a) }}
          >
            <span className="xeplr-factory-autocomplete-label">{a.label}</span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * SEVERAL VALUES, AS CHIPS (suggest.js, tag mode). A pick — or Enter on what
 * was typed — adds a chip and empties the box for the next; the same value
 * again adds one to its quantity. Each chip has its picture, its name, a
 * quantity box (with `quantity`) and ×. The chips are the field's value; the
 * screen's events keep them — the field has no column.
 */
function TagsView({ node, p, design, value, error, onChange, onBlur, disabled, suggest }) {
  const tags = Array.isArray(value) ? value : []
  const [typed, setTyped] = useState('')
  const sg = useSuggestions({ suggest, design })
  const full = tags.length >= tagLimit(p)
  const camera = useWebScan({ p, suggest, design, disabled: disabled || full })
  // Scanned one after another: each adds a chip (or one more of it), the camera opens again.
  const tagsRef = useRef(tags); tagsRef.current = tags
  const scan = () => camera.run((hit) => {
    const before = tagsRef.current
    const again = before.some((x) => x && x.value === hit.value)
    const next = addTag(before, hit, Boolean(p.quantity))
    tagsRef.current = next
    sg.close(); setTyped(''); onChange(next)
    const name = hit.label || hit.value
    return !again ? `Added ${name}` : p.quantity ? `One more ${name}` : `${name} is added already`
  }, { many: true, full: () => tagsRef.current.length >= tagLimit(p) })
  const add = (s) => {
    sg.close()
    setTyped('')
    onChange(addTag(tags, s, Boolean(p.quantity)))
  }
  const onKey = (e) => {
    if (e.key === 'ArrowDown' && sg.items.length) { e.preventDefault(); sg.setActive((i) => (i + 1) % sg.items.length) }
    else if (e.key === 'ArrowUp' && sg.items.length) { e.preventDefault(); sg.setActive((i) => (i <= 0 ? sg.items.length - 1 : i - 1)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (sg.open && sg.active >= 0 && sg.items[sg.active]) add(sg.items[sg.active])
      else if (typed.trim()) {
        // A code (a handheld scanner types it and Enter): the suggestion that has it, asked now if need be.
        const v = typed.trim()
        const hit = suggestionForCode(sg.items, v)
        if (hit || !p.scan || !suggest) add(hit || { value: v })
        else Promise.resolve(suggest(v)).then((list) => add(suggestionForCode(list, v) || { value: v }), () => add({ value: v }))
      }
    }
    else if (e.key === 'Backspace' && !typed && tags.length) onChange(removeTag(tags, tags.length - 1))
    else if (e.key === 'Escape') sg.setOpen(false)
  }
  const listId = `${ids(node)}-suggestions`
  const shown = sg.open && (sg.items.length > 0 || (!sg.loading && sg.asked))
  return (
    <Field node={node} p={p} error={error}>
      <div className={'xeplr-factory-tags' + (disabled ? ' is-disabled' : '')}>
        {tags.length > 0 && (
          <ul className="xeplr-factory-tags-chips" aria-label={`${p.label || p.name}: chosen`}>
            {tags.map((t, i) => (
              <li key={`${t.value}-${i}`} className="xeplr-factory-tag">
                {t.image && <img className="xeplr-factory-tag-image" src={t.image} alt="" loading="lazy" />}
                <span className="xeplr-factory-tag-text" title={t.sub || undefined}>{t.label || t.value}</span>
                {p.quantity && (
                  <input
                    className="xeplr-factory-tag-qty"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    aria-label={`How many ${t.label || t.value}`}
                    value={t.qty ?? 1}
                    disabled={disabled || design}
                    onChange={(e) => onChange(setTagQty(tags, i, e.target.value === '' ? '' : Number(e.target.value)))}
                  />
                )}
                <button type="button" className="xeplr-factory-tag-remove" aria-label={`Remove ${t.label || t.value}`} disabled={disabled || design}
                  onClick={() => onChange(removeTag(tags, i))}>×</button>
              </li>
            ))}
          </ul>
        )}
        <div className="xeplr-factory-autocomplete">
          <input
            className="xeplr-factory-input"
            type="text"
            autoComplete="off"
            role="combobox"
            aria-expanded={shown ? true : false}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={sg.active >= 0 ? `${listId}-${sg.active}` : undefined}
            placeholder={full ? `At most ${tagLimit(p)}` : (p.placeholder || '')}
            value={typed}
            onChange={(e) => { setTyped(e.target.value); sg.setAsked(e.target.value) }}
            onKeyDown={onKey}
            {...inputProps(node, p, error, disabled || full, () => { setTimeout(() => sg.setOpen(false), 150); onBlur() })}
          />
          {sg.loading && <span className="xeplr-factory-autocomplete-busy" aria-hidden="true" />}
          {shown && <SuggestionList listId={listId} s={sg} onPick={add} none="No suggestions — Enter adds what you typed." />}
        </div>
        {camera.button(scan)}
      </div>
      {camera.note}
    </Field>
  )
}

function SingleAutocompleteView({ node, p, design, value, error, onChange, onBlur, disabled, suggest, onPick, addNew }) {
  const sg = useSuggestions({ suggest, design })
  const adds = (addNew && addNew.items) || []
  const pick = (s) => {
    sg.close()
    if (onPick) onPick(s)
    else onChange(s.value)
  }
  const add = (a) => { sg.close(); addNew.onAdd(a) }
  const camera = useWebScan({ p, suggest, design, disabled })
  const scan = () => camera.run((hit) => { pick(hit); return `Picked ${hit.label || hit.value}` })
  const total = sg.items.length + adds.length
  const onKey = (e) => {
    if (!sg.open || !total) return
    if (e.key === 'ArrowDown') { e.preventDefault(); sg.setActive((i) => (i + 1) % total) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sg.setActive((i) => (i <= 0 ? total - 1 : i - 1)) }
    else if (e.key === 'Enter' && sg.active >= 0) {
      e.preventDefault()
      if (sg.active < sg.items.length) pick(sg.items[sg.active])
      else add(adds[sg.active - sg.items.length])
    }
    else if (e.key === 'Escape') sg.setOpen(false)
  }
  const listId = `${ids(node)}-suggestions`
  const shown = sg.open && (sg.items.length > 0 || adds.length > 0 || (!sg.loading && sg.asked))
  return (
    <Field node={node} p={p} error={error}>
      <div className="xeplr-factory-autocomplete">
        <input
          className="xeplr-factory-input"
          type="text"
          autoComplete="off"
          role="combobox"
          aria-expanded={shown ? true : false}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={sg.active >= 0 ? `${listId}-${sg.active}` : undefined}
          placeholder={p.placeholder || ''}
          value={value ?? ''}
          onChange={(e) => { onChange(e.target.value); sg.setAsked(e.target.value) }}
          onKeyDown={onKey}
          onFocus={() => { if (adds.length) sg.setOpen(true) }}
          {...inputProps(node, p, error, disabled, () => { setTimeout(() => sg.setOpen(false), 150); onBlur() })}
        />
        {sg.loading && <span className="xeplr-factory-autocomplete-busy" aria-hidden="true" />}
        {shown && <SuggestionList listId={listId} s={sg} onPick={pick} adds={adds} onAdd={add} none="No suggestions — what you typed is kept." />}
        {camera.button(scan)}
      </div>
      {camera.note}
    </Field>
  )
}

function TextareaView(props) {
  const { node, p, value, error, onChange, onBlur, disabled } = props
  if (optionsSourceOf(node)) return <ValueTextView {...props} multiline />
  return (
    <Field node={node} p={p} error={error}>
      <textarea
        className="xeplr-factory-input xeplr-factory-textarea"
        placeholder={p.placeholder || ''}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        {...inputProps(node, p, error, disabled, onBlur)}
      />
    </Field>
  )
}

function NumberView({ node, p, value, error, onChange, onBlur, disabled }) {
  const v = p.validation || {}
  return (
    <Field node={node} p={p} error={error}>
      <input
        className="xeplr-factory-input"
        type="number"
        inputMode={v.integer ? 'numeric' : 'decimal'}
        step={v.integer ? 1 : 'any'}
        placeholder={p.placeholder || ''}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        {...inputProps(node, p, error, disabled, onBlur)}
      />
    </Field>
  )
}

function DateView({ node, p, value, error, onChange, onBlur, disabled }) {
  const v = p.validation || {}
  return (
    <Field node={node} p={p} error={error}>
      <input
        className="xeplr-factory-input"
        type="date"
        min={v.min}
        max={v.max}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        {...inputProps(node, p, error, disabled, onBlur)}
      />
    </Field>
  )
}

function CheckboxView({ node, p, value, error, onChange, onBlur, disabled }) {
  const text = boxStyle(p.style)
  return (
    <Field node={node} p={p} error={error} inline>
      <label className="xeplr-factory-check" htmlFor={ids(node)} style={{ fontSize: text.fontSize, fontWeight: text.fontWeight, fontStyle: text.fontStyle, color: text.color }}>
        <input
          type="checkbox"
          checked={Boolean(value ?? p.default)}
          onChange={(e) => onChange(e.target.checked)}
          {...inputProps(node, p, error, disabled, onBlur)}
          style={undefined}
        />
        <span>{p.label}{p.required && <span className="xeplr-factory-required" aria-hidden="true"> *</span>}</span>
      </label>
    </Field>
  )
}

function DropdownView({ node, p, design, value, error, options, onChange, onBlur, disabled, addNew }) {
  const data = p.data || {}
  const items = data.source === 'static' ? (data.options || []) : options.items
  const adds = (addNew && addNew.items) || []
  // "＋ New…" rows (addNew.js) are never a value: choosing one opens its popup.
  const choose = (v) => {
    if (v.startsWith(ADD_NEW_VALUE)) {
      const a = adds.find((x) => ADD_NEW_VALUE + x.key === v)
      if (a) addNew.onAdd(a)
      return
    }
    onChange(v)
  }
  return (
    <Field node={node} p={p} error={error || (!design && options.error) || null}>
      <select
        className="xeplr-factory-input xeplr-factory-select"
        value={value === undefined || value === null ? '' : String(value)}
        onChange={(e) => choose(e.target.value)}
        {...inputProps(node, p, error, disabled || (!design && (options.loading || Boolean(options.waiting))), onBlur)}
      >
        <option value="">{!design && options.loading ? 'Loading…' : (!design && options.waiting) || p.placeholder || 'Select…'}</option>
        {!design && items.map((o) => <option key={String(o.id)} value={String(o.id)}>{o.name}</option>)}
        {!design && adds.length > 0 && <option disabled value={ADD_NEW_VALUE + 'line'}>──────────</option>}
        {!design && adds.map((a) => <option key={a.key} value={ADD_NEW_VALUE + a.key}>{a.label}</option>)}
      </select>
      {design && <OptionsHint data={data} />}
    </Field>
  )
}

/** The options a group control shows: typed in, or loaded from a table. */
function groupItems(p, design, options) {
  const data = p.data || {}
  return data.source === 'static' ? (data.options || []) : (design ? [] : options.items)
}

/** What the designer shows in place of options it cannot load on the canvas. */
function OptionsHint({ data }) {
  const n = (data.options || []).length
  return (
    <div className="xeplr-factory-hint">
      {data.source === 'function'
        ? (data.function ? `from function ${data.function}` : 'no function chosen')
        : data.source === 'table'
        ? (data.table ? `from table ${data.table}${data.filterBy && data.filterBy.field ? `, by ${data.filterBy.field}` : ''}` : 'no table chosen')
        : `${n} option${n === 1 ? '' : 's'}`}
    </div>
  )
}

function RadioView({ node, p, design, value, error, options, onChange, onBlur, disabled }) {
  const items = groupItems(p, design, options)
  const text = boxStyle(p.style)
  return (
    <Field node={node} p={p} error={error || (!design && options.error) || null}>
      <div className={`xeplr-factory-choices xeplr-factory-choices--${p.layout === 'horizontal' ? 'horizontal' : 'vertical'}`} role="radiogroup" aria-labelledby={`${ids(node)}-label`}>
        {items.map((o) => (
          <label key={String(o.id)} className="xeplr-factory-choice" style={{ fontSize: text.fontSize, fontWeight: text.fontWeight, fontStyle: text.fontStyle, color: text.color }}>
            <input
              type="radio"
              name={p.name}
              value={String(o.id)}
              checked={value !== undefined && value !== null && String(value) === String(o.id)}
              disabled={disabled || (!design && options.loading)}
              tabIndex={disabled ? -1 : undefined}
              onChange={() => onChange(o.id)}
              onBlur={onBlur}
            />
            <span>{o.name}</span>
          </label>
        ))}
      </div>
      {design && <OptionsHint data={p.data || {}} />}
      {!design && options.loading && <div className="xeplr-factory-hint">Loading…</div>}
      {!design && !options.loading && options.waiting && <div className="xeplr-factory-hint">{options.waiting}</div>}
    </Field>
  )
}

function MultiselectView({ node, p, design, value, error, options, onChange, onBlur, disabled }) {
  const items = groupItems(p, design, options)
  const chosen = Array.isArray(value) ? value : []
  const text = boxStyle(p.style)
  const toggle = (id, on) => {
    const next = chosen.filter((v) => String(v) !== String(id))
    onChange(on ? [...next, id] : next)
  }
  return (
    <Field node={node} p={p} error={error || (!design && options.error) || null}>
      <div className={`xeplr-factory-choices xeplr-factory-choices--${p.layout === 'horizontal' ? 'horizontal' : 'vertical'}`} role="group" aria-labelledby={`${ids(node)}-label`}>
        {items.map((o) => (
          <label key={String(o.id)} className="xeplr-factory-choice" style={{ fontSize: text.fontSize, fontWeight: text.fontWeight, fontStyle: text.fontStyle, color: text.color }}>
            <input
              type="checkbox"
              name={p.name}
              value={String(o.id)}
              checked={chosen.some((v) => String(v) === String(o.id))}
              disabled={disabled || (!design && options.loading)}
              tabIndex={disabled ? -1 : undefined}
              onChange={(e) => toggle(o.id, e.target.checked)}
              onBlur={onBlur}
            />
            <span>{o.name}</span>
          </label>
        ))}
      </div>
      {design && <OptionsHint data={p.data || {}} />}
      {!design && options.loading && <div className="xeplr-factory-hint">Loading…</div>}
    </Field>
  )
}

function DatetimeView({ node, p, value, error, onChange, onBlur, disabled }) {
  const v = p.validation || {}
  return (
    <Field node={node} p={p} error={error}>
      <input
        className="xeplr-factory-input"
        type="datetime-local"
        min={v.min}
        max={v.max}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        {...inputProps(node, p, error, disabled, onBlur)}
      />
    </Field>
  )
}

/**
 * A file field holds the stored file's PATH, not the file — or, with
 * `multiple`, a list of them. Picking one uploads it straight away (`upload`,
 * supplied by the screen) and what comes back is the value saved with the
 * record. A stored picture shows as a thumbnail when the screen can read it
 * back (`readFile`).
 */
function FileView({ node, p, design, value, error, onChange, onBlur, disabled, readOnly, upload, readFile }) {
  const several = Boolean(p.multiple)
  const files = several ? (Array.isArray(value) ? value : []) : value ? [value] : []
  const { style, ...aria } = inputProps(node, p, error, disabled, onBlur)
  return (
    <Field node={node} p={p} error={error}>
      <FileField
        id={aria.id}
        rules={p}
        files={files}
        onChange={(paths) => onChange(several ? paths : paths[0])}
        onBlur={onBlur}
        upload={upload ? (file) => upload(file, node) : undefined}
        readFile={readFile}
        disabled={disabled}
        readOnly={readOnly}
        design={design}
        inputProps={aria}
        style={style}
      />
    </Field>
  )
}

/** The name at the end of a stored path, for showing what is attached. */
export function fileName(path) {
  const s = String(path)
  const cut = s.slice(s.lastIndexOf('/') + 1)
  // Stored names start with the id that keeps them apart: "a1b2c3__report.pdf".
  const sep = cut.indexOf('__')
  return sep === -1 ? cut : cut.slice(sep + 2)
}

/**
 * The journey across the top: a circle per step, the ones behind it done. It is
 * the same bar on the canvas and on a live screen — clicking a step opens it,
 * which in the builder is how you get at that step's controls.
 */
function StepperView({ node, p, design, stepper }) {
  const steps = stepsOf(node)
  const active = stepper && Number.isInteger(stepper.active) ? stepper.active : 0
  const go = stepper && stepper.onStep
  const text = boxStyle(p.style)
  if (p.display === 'tabs') return <TabsView node={node} p={p} design={design} steps={steps} active={active} go={go} stepper={stepper} />
  return (
    <div className="xeplr-factory-stepper" style={{ ...fieldStyle(p.style), ...text }}>
      <ol className="xeplr-factory-steps">
        {steps.map((s, i) => {
          const off = Boolean(stepper && stepper.isDisabled && stepper.isDisabled(i))
          const state = off ? 'is-off' : i === active ? 'is-active' : i < active ? 'is-done' : ''
          return (
            <li key={s.key} className={`xeplr-factory-step ${state}`} aria-current={i === active ? 'step' : undefined}>
              <button
                type="button"
                className="xeplr-factory-step-button"
                // On the canvas a press must still be able to drag the control,
                // so the step is taken on click, never on mousedown.
                onClick={(e) => { if (go && !off) { e.stopPropagation(); go(i) } }}
                disabled={off}
                aria-disabled={off || undefined}
                tabIndex={design ? -1 : undefined}
              >
                <span className="xeplr-factory-step-mark" aria-hidden="true">{i < active ? '✓' : (p.showNumbers === false ? '' : i + 1)}</span>
                <span className="xeplr-factory-step-label">{s.label}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/**
 * The same steps as a row of tabs: any one opens with a click (the app's
 * `step` hook still has the last word), arrow keys move along the row. On the
 * canvas a click opens a tab too, which is how its controls are reached.
 */
function TabsView({ node, p, design, steps, active, go, stepper }) {
  const keyDown = (e) => {
    if (!go || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return
    e.preventDefault()
    const way = e.key === 'ArrowRight' ? 1 : -1
    for (let i = active + way; i >= 0 && i < steps.length; i += way) {
      if (!(stepper && stepper.isDisabled && stepper.isDisabled(i))) { go(i); return }
    }
  }
  return (
    <div className="xeplr-factory-tabs" role="tablist" aria-label={node.id} style={{ ...fieldStyle(p.style), ...boxStyle(p.style) }} onKeyDown={keyDown}>
      {steps.map((s, i) => {
        const off = Boolean(stepper && stepper.isDisabled && stepper.isDisabled(i))
        return (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={i === active}
            className={'xeplr-factory-tab' + (i === active ? ' is-active' : '')}
            onClick={(e) => { if (go && !off) { e.stopPropagation(); go(i) } }}
            disabled={off}
            tabIndex={design ? -1 : i === active ? 0 : -1}
          >
            {s.label}
          </button>
        )
      })}
    </div>
  )
}

function LabelView({ p, fold }) {
  const variant = p.variant || 'text'
  const preset = LABEL_PRESETS[variant] || LABEL_PRESETS.text
  const Tag = variant === 'heading' ? 'h2' : variant === 'subheading' ? 'h3' : 'p'
  const s = { fontSize: preset.fontSize, fontWeight: preset.fontWeight, ...(p.style || {}) }
  // A FOLDING HEADING (props.folds): a press opens or closes the controls under it.
  const body = fold
    ? (
      <button type="button" className="xeplr-factory-fold" aria-expanded={fold.open} onClick={fold.toggle}>
        <span className={'xeplr-factory-fold-mark' + (fold.open ? ' is-open' : '')} aria-hidden="true">›</span>
        {p.text}
      </button>
    )
    : p.text
  return (
    <Tag
      className={`xeplr-factory-text xeplr-factory-text--${variant}`}
      style={{ ...fieldStyle(s), ...boxStyle(s) }}
    >
      {body}
    </Tag>
  )
}

/**
 * A form inside this one.
 *
 * On a running screen, its title and then the form itself — drawn by the page
 * (`subform.render`), because a design never mounts a controller; until it
 * has loaded, or when it cannot, that is said in the space it will take.
 *
 * On the builder's canvas, what it will draw and how it is linked — never the
 * form itself, which is another screen's to design.
 */
function SubformView({ p, node, design, subform }) {
  if (!design && subform) {
    const sub = subform.sub
    return (
      <div className="xeplr-factory-subform" style={boxStyle(p.style)}>
        {p.title && <div className="xeplr-factory-subform-title">{p.title}</div>}
        {sub.error && <div className="xeplr-factory-invalid" role="alert">{sub.error}</div>}
        {!sub.error && !sub.document && <div className="xeplr-factory-hint">Loading…</div>}
        {!sub.error && sub.document && subform.render && subform.render(node, sub)}
      </div>
    )
  }
  return (
    <div className="xeplr-factory-subform xeplr-factory-subform--design" style={boxStyle(p.style)}>
      {p.title && <div className="xeplr-factory-subform-title">{p.title}</div>}
      <div className="xeplr-factory-subform-what">
        {p.screen ? <>Form <code>{p.screen}</code></> : 'Choose a form'}
        {p.belongsTo ? <>, linked by <code>{p.belongsTo}</code></> : ', and the field that links it'}
      </div>
    </div>
  )
}

// Rows the workflow handed the screen, a tick per row. The value is the rows
// ticked. In the designer: three placeholder rows, so it reads as a table.
function TableView({ node, p, design, value, error, onChange, disabled, rows }) {
  const shown = design ? [{ ref: 'A1', amount: 500 }, { ref: 'A2', amount: 20 }, { ref: 'A3', amount: 75 }] : (rows || [])
  const columns = tableColumns(p, shown)
  const chosen = Array.isArray(value) ? value : []
  const selectable = p.selectable !== false
  const ticked = (row) => chosen.some((c) => c === row || JSON.stringify(c) === JSON.stringify(row))
  const toggle = (row, on) => {
    const rest = chosen.filter((c) => !(c === row || JSON.stringify(c) === JSON.stringify(row)))
    onChange(on ? [...rest, row] : rest)
  }
  const all = shown.length > 0 && shown.every(ticked)
  const text = boxStyle(p.style)
  return (
    <Field node={node} p={p} error={error}>
      <div className="xeplr-factory-table-wrap" role="group" aria-labelledby={`${ids(node)}-label`}>
        {shown.length === 0 ? (
          <div className="xeplr-factory-hint">Nothing to show.</div>
        ) : (
          <table className="xeplr-factory-table" style={{ fontSize: text.fontSize, color: text.color }}>
            <thead>
              <tr>
                {selectable && (
                  <th className="xeplr-factory-table-tick">
                    <input type="checkbox" aria-label="Tick every row" checked={all} disabled={disabled}
                      onChange={(e) => onChange(e.target.checked ? shown.slice() : [])} />
                  </th>
                )}
                {columns.map((c) => <th key={c}>{c}</th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((row, i) => (
                <tr key={i} className={selectable && ticked(row) ? 'is-ticked' : undefined}>
                  {selectable && (
                    <td className="xeplr-factory-table-tick">
                      <input type="checkbox" aria-label={'Row ' + (i + 1)} checked={ticked(row)} disabled={disabled}
                        onChange={(e) => toggle(row, e.target.checked)} />
                    </td>
                  )}
                  {columns.map((c) => {
                    const v = row ? row[c] : null
                    return <td key={c} className={typeof v === 'number' ? 'is-number' : undefined}>{v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {!design && selectable && shown.length > 0 && (
        <div className="xeplr-factory-hint">{chosen.length} of {shown.length} ticked</div>
      )}
      {design && <div className="xeplr-factory-hint">Rows from {p.rows || '— set "Rows from"'}</div>}
    </Field>
  )
}

function ListControl({ node, design, list }) {
  return <ListView node={node} design={design} {...(list || {})} />
}

export const VIEWS = {
  id: IdView,
  text: TextView,
  autocomplete: AutocompleteView,
  textarea: TextareaView,
  number: NumberView,
  date: DateView,
  checkbox: CheckboxView,
  dropdown: DropdownView,
  radio: RadioView,
  multiselect: MultiselectView,
  datetime: DatetimeView,
  file: FileView,
  stepper: StepperView,
  label: LabelView,
  list: ListControl,
  buttons: ({ node, design, buttons }) => <ButtonsView node={node} design={design} panel={buttons} />,
  feed: ({ node, design, feed }) => <FeedView node={node} design={design} feed={feed} />,
  details: ({ node, design, details }) => <DetailsView node={node} design={design} details={details} />,
  tiles: ({ node, design, tiles }) => <TilesView node={node} design={design} tiles={tiles} />,
  recorder: ({ node, design, recording }) => <RecorderView node={node} design={design} recording={recording} />,
  table: TableView,
  subform: SubformView
}
