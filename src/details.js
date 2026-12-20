// A RECORD'S DETAILS — what is known about one record, read only, in
// sections: an order's products, its contact and address, its shipping
// updates. Pure: no React, no fetching — used by the controller, by the server
// (@xeplr/factory reads it through ./model) and by any other renderer.
//
// The SECTIONS are worked out by a function of the app, registered with
// @xeplr/actions for event "recordDetails" and named in the control's
// `detailsFrom`. It is given the record the screen is about (ctx.record,
// ctx.id) — so it can add what is not a column: what the shop knows, what a
// courier said — and returns sections. Everything is TEXT THE SERVER WROTE.
//
// A row's `tone` (one of the badge tones: success, warning, danger…) colours it.
//
// Two sections are drawn differently, across the whole width, above the rest:
//   { kind: 'header', title: '#GA3068', sub: 'Naresh, Chennai',
//     badges: [{ text: 'Ordered', tone: 'accent' }], aside: '₹8,883 · COD' }
//                                   the record's own line: big title, pills
//   { kind: 'journey', title: 'Timeline',
//     steps: [{ label: 'Placed', at: '19 Nov', sub: 'Shopify', done: true, tone? }] }
//                                   a dot per step joined by a line — where it is
//   { kind: 'journey', tabs: [{ label: 'Trip 1 · To the customer', sub?, steps }, …], selected?: 2 }
//                                   a journey per stage (an order's trips), one
//                                   shown at a time; a press on a tab shows its
//                                   own (`selected`: the one shown first, else the last)
//   { kind: 'video', title: 'Interview video', src: 'https://…/play/<signed>',
//     type: 'video/webm', poster?: 'https://…/still.jpg',
//     marks: [{ at: 0, label: 'Question 1' }, { at: 95.5, label: 'Question 2' }] }
//                                   a recorded video, played in the page: the
//                                   browser's own controls (play, pause, seek,
//                                   volume, full screen); each mark a button
//                                   that jumps to its second
//
//   { sections: [
//       { title: 'Contact',
//         rows: [{ label: 'Phone', text: '+91 98…', href: 'tel:+9198…' },
//                { label: 'Address', text: '12 MG Road\nBengaluru' }] },
//       { title: 'Products',
//         items: [{ src, name, detail, qty, href? }] },
//       { title: 'Costs',
//         rows: [{ label: 'Trip 1', text: 'Shipping ₹80', button: { id: 'remove-cost',
//                  values: { lineId: 'c1' }, title: 'Remove Shipping ₹80?' } }] } ],
//     more: true }                 ← a "More" button: asked again with ctx.query.more
//
// A row with nothing to say is left out — "shows only what the record has".
// A row's `button` is one of the panel's `rowButtons` (by id), pressed on the
// record with the values the row gives its fields (rowButtonFor); an item's
// `href` opens it (its page on the shop).
// `href` may be a web address, tel: or mailto: — nothing else, so a value can
// never be a script. A video's `src` may be a web address or an address on
// the app's own server ("/api/…", never "//…"): a signed, short-lived address
// the function made, since a <video> cannot send the app's sign-in token. With `more`, a "More" button asks the function again with
// ctx.query.more = true; what it answers then is drawn under the rest, and is
// never saved anywhere.

import { BADGE_TONES } from './tones.js'
import { journeyOf } from './listRows.js'

export const DETAILS_EVENT = 'recordDetails'

/** Most sections, rows per section and items per section kept from one answer. */
export const MAX_SECTIONS = 20
export const MAX_ROWS = 50
export const MAX_ITEMS = 100
/** Most characters of one value. */
export const MAX_DETAIL_TEXT = 2000
/** Most tabs one journey may have (an order's trips). */
export const MAX_JOURNEY_TABS = 10
/** Most marks (moments to jump to) on one video. */
export const MAX_VIDEO_MARKS = 100
/** Most characters of a video's address. */
export const MAX_VIDEO_SRC = 4000

const HREF = /^(https?:\/\/|tel:|mailto:)/i

function text(v) {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : ''
}

/** A link a value may carry — http(s), tel: or mailto: — or null. */
export function safeHref(v) {
  const s = text(v).trim()
  return s && HREF.test(s) ? s : null
}

/**
 * Where a video may be played from — a web address (http / https), or a path
 * on the app's own server ("/api/recording-play/…"); never "//host", a
 * script, data: or blob: — or null.
 */
export function safeVideoSrc(v) {
  const s = text(v).trim()
  if (!s || s.length > MAX_VIDEO_SRC) return null
  if (/^https?:\/\//i.test(s)) return s
  if (s[0] === '/' && s[1] !== '/' && s[1] !== '\\') return s
  return null
}

/** A video section's moments to jump to: [{ at: seconds, label }], in time order, each once. */
export function videoMarksOf(marks) {
  const seen = new Set()
  return (Array.isArray(marks) ? marks : [])
    .filter((m) => m && text(m.label) && Number.isFinite(Number(m.at)) && m.at !== null && m.at !== '' && Number(m.at) >= 0)
    .map((m) => ({ at: Math.round(Number(m.at) * 10) / 10, label: text(m.label).slice(0, 80) }))
    .sort((a, b) => a.at - b.at)
    .filter((m) => { const k = m.at + '|' + m.label; if (seen.has(k)) return false; seen.add(k); return true })
    .slice(0, MAX_VIDEO_MARKS)
}

/** Most values a row's button may give its fields. */
export const MAX_ROW_BUTTON_VALUES = 20
const BUTTON_ID = /^[A-Za-z][A-Za-z0-9_-]{0,62}$/

/**
 * A ROW'S BUTTON — one of the panel's rowButtons, by id, with the values its
 * popup's fields are given (the row's own: which cost line) and, optionally,
 * the popup's title for this row ("Remove Shipping ₹80?"). The fields given
 * are not asked; the server checks them as it checks any press (a fed
 * choice's value must be one its function offers). Anything else: none.
 */
function rowButtonOf(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b) || !(typeof b.id === 'string' && BUTTON_ID.test(b.id))) return null
  const values = {}
  const given = b.values && typeof b.values === 'object' && !Array.isArray(b.values) ? b.values : {}
  Object.keys(given).slice(0, MAX_ROW_BUTTON_VALUES).forEach((k) => {
    const v = given[k]
    if (/^[A-Za-z][A-Za-z0-9_]{0,62}$/.test(k) && (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)))) values[k] = typeof v === 'string' ? v.slice(0, MAX_DETAIL_TEXT) : v
  })
  return { id: b.id, values, title: text(b.title).slice(0, 200) || null }
}

/**
 * The button a row offers, as it is pressed: the panel's rowButton of that
 * id (its label, function, ask) with the row's title — or null when the
 * panel has none of that id. `values`: what its fields are given.
 */
export function rowButtonFor(node, row) {
  const b = row && row.button
  if (!b) return null
  const list = (node && node.props && Array.isArray(node.props.rowButtons)) ? node.props.rowButtons : []
  const def = list.find((x) => x && x.id === b.id)
  if (!def) return null
  const button = b.title && def.ask ? { ...def, ask: { ...def.ask, title: b.title } } : def
  return { button, values: b.values || {} }
}

/**
 * What a recordDetails function returned, as sections a renderer can draw.
 * Rows with no text and sections with nothing in them are dropped.
 * Accepts { sections, more } or the sections alone.
 */
export function detailsOf(out) {
  const list = Array.isArray(out) ? out : out && Array.isArray(out.sections) ? out.sections : []
  const sections = []
  for (const s of list) {
    if (!s || typeof s !== 'object') continue
    if (s.kind === 'header') {
      if (!text(s.title)) continue
      const badges = (Array.isArray(s.badges) ? s.badges : []).filter((b) => b && text(b.text)).slice(0, 6)
        .map((b) => ({ text: text(b.text), tone: BADGE_TONES.includes(b.tone) ? b.tone : 'muted' }))
      sections.push({ kind: 'header', title: text(s.title), sub: text(s.sub) || null, badges, aside: text(s.aside) || null })
      if (sections.length >= MAX_SECTIONS) break
      continue
    }
    if (s.kind === 'video') {
      // No playable address, no player: a section the record has nothing for is left out.
      const src = safeVideoSrc(s.src)
      if (!src) continue
      const type = typeof s.type === 'string' && /^video\/[\w.+-]+(;.*)?$/i.test(s.type.trim()) ? s.type.trim() : null
      sections.push({ kind: 'video', title: text(s.title) || null, src, type, poster: safeHref(s.poster) && /^https?:/i.test(s.poster) ? text(s.poster).trim() : null, marks: videoMarksOf(s.marks) })
      if (sections.length >= MAX_SECTIONS) break
      continue
    }
    if (s.kind === 'journey') {
      // TABS: one journey per stage the record went through — an order's trips
      // (to the customer, coming back, sent again) — one shown at a time.
      const tabs = (Array.isArray(s.tabs) ? s.tabs : []).filter((t) => t && typeof t === 'object' && text(t.label))
        .slice(0, MAX_JOURNEY_TABS)
        .map((t) => ({ label: text(t.label).slice(0, 80), sub: text(t.sub).slice(0, 120) || null, steps: journeyOf(t.steps).slice(0, MAX_ROWS) }))
        .filter((t) => t.steps.length)
      if (tabs.length) {
        const n = Number(s.selected)
        const selected = Number.isInteger(n) && n >= 0 && n < tabs.length ? n : tabs.length - 1
        sections.push({ kind: 'journey', title: text(s.title) || null, steps: tabs[selected].steps, tabs, selected })
        if (sections.length >= MAX_SECTIONS) break
        continue
      }
      const steps = journeyOf(s.steps).slice(0, MAX_ROWS)
      if (!steps.length) continue
      sections.push({ kind: 'journey', title: text(s.title) || null, steps })
      if (sections.length >= MAX_SECTIONS) break
      continue
    }
    const rows = (Array.isArray(s.rows) ? s.rows : [])
      .filter((r) => r && text(r.text).trim())
      .slice(0, MAX_ROWS)
      .map((r) => ({ label: text(r.label) || null, text: text(r.text).slice(0, MAX_DETAIL_TEXT), href: safeHref(r.href), tone: BADGE_TONES.includes(r.tone) ? r.tone : null, button: rowButtonOf(r.button) }))
    const items = (Array.isArray(s.items) ? s.items : [])
      .filter((i) => i && (text(i.name) || text(i.src)))
      .slice(0, MAX_ITEMS)
      .map((i) => ({ src: safeHref(i.src), name: text(i.name) || null, detail: text(i.detail) || null, qty: Number.isFinite(Number(i.qty)) && i.qty !== null && i.qty !== '' ? Number(i.qty) : null, href: safeHref(i.href) }))
    if (!rows.length && !items.length) continue
    sections.push({ kind: 'facts', title: text(s.title) || null, rows, items })
    if (sections.length >= MAX_SECTIONS) break
  }
  return { sections, more: Boolean(out && !Array.isArray(out) && out.more) }
}

/** Every problem with a details control's props (all but detailsFrom), as [{ path, message }]. */
export function detailsProblems(props, at) {
  const out = []
  const err = (path, message) => out.push({ path, message })
  const p = props || {}
  if (p.title !== undefined && typeof p.title !== 'string') err(`${at}.props.title`, 'must be a string')
  if (p.columns !== undefined && ![1, 2, 3].includes(p.columns)) err(`${at}.props.columns`, 'must be 1, 2 or 3 — how many sections side by side')
  if (p.moreLabel !== undefined && typeof p.moreLabel !== 'string') err(`${at}.props.moreLabel`, 'must be a string — the More button\'s label')
  if (p.empty !== undefined && typeof p.empty !== 'string') err(`${at}.props.empty`, 'must be a string — what shows when there is nothing')
  return out
}
