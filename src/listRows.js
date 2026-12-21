// What a function-fed list row carries for two column kinds and its menu.
// Pure: no React — the designs draw them (designs/FedList.jsx, listExtras.jsx).
//
//   steps     a column whose value is a journey: [{ label, at, done, tone? }],
//             drawn as a stepper — a dot per step (filled when done), joined
//             by a line, the label and its time under it. tone: success when
//             done (danger for a late step), muted when not
//   progress  a column whose value is how far along: { done: 3, of: 5,
//             label?: 'tasks' } → "3 of 5 tasks" over a thin bar (the
//             column's `text` field, when set, says it instead)
//   rowMenu   the "…" at the end of each row: [{ label, action, field? }] —
//             open (the row, as a click on it), link (the URL in `field`, in a
//             new tab) or copy (the text in `field`). An entry whose field is
//             empty on a row is not offered on that row.
//             run: a BUTTON on that row's record — { label, action: "run", id,
//             run: "<function>", params?, ask?, when?, variant? } — pressed
//             as a buttons panel's are (buttons.js), offered when its `when`
//             holds for the row
import { BADGE_TONES } from './tones.js'
import { buttonShown } from './buttons.js'

export const ROW_MENU_ACTIONS = ['open', 'link', 'copy', 'run']

/** The keys a "run" entry may carry besides label, action and id. */
export const ROW_RUN_KEYS = ['run', 'params', 'ask', 'when', 'disabledWhen', 'variant']

/** A "run" entry as the button it is: { id, label, action: <function>, params?, ask?, when?, … }. */
export function rowMenuButton(m) {
  if (!m || m.action !== 'run') return null
  const b = { id: m.id, label: m.label, action: m.run }
  ;['params', 'ask', 'when', 'disabledWhen', 'variant'].forEach((k) => { if (m[k] !== undefined) b[k] = m[k] })
  return b
}

/** A list's "run" entries, as buttons. */
export function rowMenuButtons(node) {
  const menu = node && node.type === 'list' && node.props && Array.isArray(node.props.rowMenu) ? node.props.rowMenu : []
  return menu.map(rowMenuButton).filter(Boolean)
}

/** A steps value as drawn: each with a label, its time ('' when none), done or not, and a known tone. */
export function journeyOf(value) {
  return (Array.isArray(value) ? value : []).filter((s) => s && typeof s === 'object' && s.label !== undefined && s.label !== null && s.label !== '')
    .map((s) => {
      const done = Boolean(s.done)
      const tone = BADGE_TONES.includes(s.tone) ? s.tone : (done ? 'success' : 'muted')
      // sub: a second line under the time — who did it, a note. Optional.
      return { label: String(s.label), at: s.at === undefined || s.at === null ? '' : String(s.at), sub: s.sub === undefined || s.sub === null ? '' : String(s.sub), done, tone }
    })
}

/**
 * A steps hover box's answer as SEVERAL ROWS — [{ label, sub?, steps: [...] }]
 * (an order's trips, each its own journey) — or null when it is one journey.
 */
export function stepRowsOf(list) {
  if (!Array.isArray(list) || !list.length || !list.every((g) => g && Array.isArray(g.steps))) return null
  const str = (v) => (v === undefined || v === null ? '' : String(v))
  return list.filter((g) => g.steps.length).map((g) => ({ label: str(g.label), sub: str(g.sub), steps: g.steps }))
}

/**
 * A progress value as drawn, or null when it cannot be read.
 *   { done: 3, of: 5, label: 'tasks' } → { done: 3, of: 5, label: 'tasks', words: '3 of 5 tasks', ratio: 0.6, complete: false }
 * The bar is clamped to 0–100%; the words say what the row says.
 */
export function progressOf(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const done = Number(value.done)
  const of = Number(value.of)
  if (!Number.isFinite(done) || !Number.isFinite(of) || done < 0 || of < 0) return null
  const label = value.label === undefined || value.label === null ? '' : String(value.label)
  const ratio = of > 0 ? Math.min(1, done / of) : 0
  return { done, of, label, words: `${done} of ${of}${label ? ' ' + label : ''}`, ratio, complete: of > 0 && done >= of }
}

/** The menu entries one row offers: those it has a value for; open only when the row can open. */
export function menuItemsFor(row, menu, canOpen) {
  return (Array.isArray(menu) ? menu : []).filter((m) => {
    if (!m || !ROW_MENU_ACTIONS.includes(m.action)) return false
    if (m.action === 'open') return Boolean(canOpen)
    if (m.action === 'run') return buttonShown(rowMenuButton(m), row || {})
    const v = row ? row[m.field] : undefined
    return v !== undefined && v !== null && v !== ''
  })
}

function cleanOptions(out) {
  return out && Array.isArray(out.options)
    ? out.options.filter((o) => o && o.key !== undefined && o.key !== null && String(o.key) !== '').map((o) => ({ key: String(o.key), label: o.label === undefined || o.label === null || o.label === '' ? String(o.key) : String(o.label) }))
    : []
}
function shownOf(options, asked, out) {
  return options.some((o) => o.key === asked) ? asked : out && out.value !== undefined && out.value !== null ? String(out.value) : (options[0] ? options[0].key : '')
}

/** A list's dropdown (props.pick as { label }): the options the function gave, and the one shown — asked for, else the function's. */
export function pickOf(p, list, query) {
  if (p.pick && Array.isArray(p.pick)) return { options: [], value: '' }
  const out = p.pick && list && list.pick && typeof list.pick === 'object' ? list.pick : null
  const options = cleanOptions(out)
  const asked = query && query.pick ? String(query.pick) : ''
  const value = shownOf(options, asked, out)
  return { options, value }
}

/**
 * SEVERAL DROPDOWNS — props.pick as [{ key, label, hidden }]. The choices are
 * ONE text in the URL and on the wire, "year:2027;person:s12" (each value
 * URI-encoded), shared by every list on the screen: a list that names a key
 * with `hidden: true` reads the choice made above it and draws no dropdown.
 */
export function decodePicks(text) {
  const out = {}
  String(text || '').split(';').forEach((part) => {
    if (!part) return
    const at = part.indexOf(':')
    if (at < 1) return
    try { out[part.slice(0, at)] = decodeURIComponent(part.slice(at + 1)) } catch (e) { /* unreadable: not chosen */ }
  })
  return out
}
export function encodePicks(values) {
  return Object.keys(values || {}).filter((k) => values[k] !== undefined && values[k] !== null && values[k] !== '')
    .map((k) => `${k}:${encodeURIComponent(String(values[k]))}`).join(';')
}
/** The text with one dropdown's choice changed (or let go, with ''). */
export function withPick(text, key, value) {
  return encodePicks({ ...decodePicks(text), [key]: value })
}

/**
 * The dropdowns a list draws: [{ key, label, options, value }] — each it names,
 * not hidden, that the function gave options for; value: asked for, else the function's.
 */
export function picksOf(p, list, query) {
  if (!p.pick || !Array.isArray(p.pick)) return []
  const given = list && list.pick && typeof list.pick === 'object' ? list.pick : {}
  const asked = decodePicks(query && query.pick)
  return p.pick.filter((one) => one && one.key && !one.hidden).map((one) => {
    const out = given[one.key] && typeof given[one.key] === 'object' ? given[one.key] : null
    const options = cleanOptions(out)
    return { key: one.key, label: one.label || '', options, value: shownOf(options, asked[one.key] || '', out) }
  }).filter((one) => one.options.length > 0)
}

/**
 * A "cells" column's value as drawn: a strip of small boxes — the days of a
 * month for one person, say — each { key, label, text, tone, title, disabled }.
 * `label` is small on top (the day), `text` the mark under it ("L"); a cell
 * with no key is dropped; at most 62.
 */
export function cellsOf(value) {
  return (Array.isArray(value) ? value : []).filter((x) => x && x.key !== undefined && x.key !== null && String(x.key) !== '').slice(0, 62).map((x) => ({
    key: String(x.key),
    label: x.label === undefined || x.label === null ? '' : String(x.label),
    text: x.text === undefined || x.text === null ? '' : String(x.text),
    tone: BADGE_TONES.includes(x.tone) ? x.tone : '',
    title: x.title === undefined || x.title === null ? '' : String(x.title),
    disabled: Boolean(x.disabled)
  }))
}

/**
 * The button a "cells" column presses: the list's rowMenu "run" entry its
 * `cellRun` names. A press sends the cell's key as that entry's ask field
 * `cellValue` — no dialog. Null when the column has none.
 */
export function cellButtonOf(props, column) {
  if (!column || column.display !== 'cells' || !column.cellRun) return null
  const m = (Array.isArray(props && props.rowMenu) ? props.rowMenu : []).find((x) => x && x.action === 'run' && x.id === column.cellRun)
  return m ? rowMenuButton(m) : null
}
