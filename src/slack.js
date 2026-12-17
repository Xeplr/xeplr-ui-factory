// THE SLACK DOCUMENT — a Slack message designed in blocks, against a sample of
// what a sender (a webhook) posts, and the message Slack is sent. Pure and
// immutable: no React, no storage, no sending (a host posts what fillSlack
// makes — one copy of this code for the designer's preview and for the send).
//
//   {
//     kind: 'xeplr-slack', version: 1,
//     id: 'shipment_update', name: 'Shipment update',
//     text: 'Order {{order_id}} is {{current_status}}',  ← the notification line: phones and Slack's sidebar show it
//     color?: '#22c55e',                                  ← a bar down the message's left edge
//     sample?: { … },                                     ← what the sender posts, kept to design against
//     blocks: [ { id, type, props } ]                      ← top to bottom
//   }
//
// ── WHY NOT HTML ─────────────────────────────────────────────────────────
// Slack draws no HTML. A message is Block Kit: headers, sections of text,
// two-column fields, pictures, buttons, dividers, small print. So these blocks
// are Slack's own, each made into its Block Kit JSON here.
//
// ── VALUES ───────────────────────────────────────────────────────────────
// `{{customer.name}}` is a path into what the sender posted; `{{amount|money}}`
// with a format (SLACK_FORMATS). In a "list" block, `{{item.x}}` is the item
// the line is for; in a "table" block, the item the row is for. Values are put in AFTER a text's own marks (**bold**,
// [words](link)) are turned into Slack's, and every value has &, < and >
// escaped — so a customer named "<!channel>" cannot ping a channel, and a
// value can never make a link a designer did not draw. A filled link or
// picture address must be http(s) (a link may be mailto: or tel:), or the
// message is refused (SLACK_BAD_VALUE).

import { safeHref } from './details.js'
import { addBlock as addAny, setBlockProps, moveBlock, removeBlock, copyBlock, findBlock, MAX_SAMPLE_BYTES } from './email.js'
import { conditionMet } from './buttons.js'
import { getAtPath } from './propertyPath.js'

export const SLACK_KIND = 'xeplr-slack'
export const SLACK_VERSION = 1

/** Slack's own limits (api.slack.com/reference/block-kit), and ours under them. */
export const MAX_SLACK_BLOCKS = 50
export const MAX_SLACK_TEXT = 3000
export const MAX_SLACK_HEADER = 150
export const MAX_SLACK_FIELDS = 10
export const MAX_SLACK_BUTTONS = 5
export const MAX_SLACK_LINE = 4000
export const MAX_LIST_ITEMS = 50
/** A table: Slack's 100 rows hold the heading, up to 98 items and an "and N more" row; 20 columns; 10,000 characters. */
export const MAX_TABLE_ROWS = 98
export const MAX_TABLE_COLUMNS = 20
export const MAX_TABLE_CHARS = 10000
export { MAX_SAMPLE_BYTES } from './email.js'

const SLACK_ID = /^[A-Za-z0-9_-]+$/
const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const VALUE_TOKEN = /\{\{\s*([A-Za-z_][\w.-]*)\s*(?:\|\s*([a-z]+)\s*)?\}\}/g
const TOKEN_START = /^\{\{\s*[A-Za-z_][\w.-]*\s*(?:\|\s*[a-z]+\s*)?\}\}/

// ── FORMATS ──────────────────────────────────────────────────────────────

// A cell that reads as a number or an amount: 1,499.00 · ₹1,499 · -3 · 12.5%
const NUMBERISH = /^[-+]?[₹$€£]?\s?\d[\d,]*(\.\d+)?\s?%?$/
const asNumber = (v) => (typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null))
// A date as it came: { at, zone }. A time written with no zone
// ("2026-12-11 16:05") is the sender's own clock — shown as written, never
// moved; one with a zone (…Z, …+05:30) or a number (epoch) is an instant,
// shown in the message's time zone.
const NO_ZONE = /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?$/
const asDate = (v, timeZone) => {
  if (v === null || v === undefined || v === '') return null
  if (typeof v === 'number') { const at = new Date(v < 1e12 ? v * 1000 : v); return Number.isNaN(at.getTime()) ? null : { at, zone: timeZone } }
  const s = String(v).trim()
  const asWritten = NO_ZONE.test(s)
  const at = new Date(asWritten ? `${s.replace(' ', 'T')}${s.length === 10 ? 'T00:00' : ''}Z` : s)
  return Number.isNaN(at.getTime()) ? null : { at, zone: asWritten ? 'UTC' : timeZone }
}

/**
 * How a value may be shown: `{{amount|money}}`. A value a format cannot read
 * (a word where a number was expected) is shown as it came.
 */
export const SLACK_FORMATS = {
  number: { label: 'Number, grouped (12,34,567)', run: (v, loc) => { const n = asNumber(v); return n === null ? null : n.toLocaleString(loc, { maximumFractionDigits: 2 }) } },
  money: { label: 'Money, two decimals (12,34,567.00)', run: (v, loc) => { const n = asNumber(v); return n === null ? null : n.toLocaleString(loc, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) } },
  date: { label: 'Date (12 Dec 2026)', run: (v, loc, tz) => { const d = asDate(v, tz); return d && d.at.toLocaleDateString(loc, { day: 'numeric', month: 'short', year: 'numeric', timeZone: d.zone }) } },
  datetime: { label: 'Date and time (12 Dec 2026, 4:05 pm)', run: (v, loc, tz) => { const d = asDate(v, tz); return d && d.at.toLocaleString(loc, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: d.zone }) } },
  upper: { label: 'CAPITALS', run: (v) => String(v).toUpperCase() },
  lower: { label: 'small letters', run: (v) => String(v).toLowerCase() }
}

/** Numbers and dates are shown the way people here write them. */
export const SLACK_LOCALE = 'en-IN'

/** An instant (a time with a zone, an epoch) is shown in the message's time zone; this one unless it says. */
export const SLACK_TIME_ZONE = 'Asia/Kolkata'

const knownZone = (z) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return true } catch (e) { return false } }

/** Whether `z` is a time zone this runtime knows (Asia/Kolkata). */
export const isTimeZone = (z) => typeof z === 'string' && knownZone(z)

/** {{x|fmt}} with a format that is not one of SLACK_FORMATS, in any words of `v`: [{ path, message }]. */
export function formatProblems(v, path = 'text') {
  const out = []
  ;[...String(JSON.stringify(v)).matchAll(VALUE_TOKEN)].forEach((m) => {
    if (m[2] && !SLACK_FORMATS[m[2]]) out.push({ path, message: `{{${m[1]}|${m[2]}}}: "${m[2]}" is not a format — ${Object.keys(SLACK_FORMATS).join(', ')}` })
  })
  return out
}

/**
 * Words with their {{values}} put in, as they are: no marks, nothing escaped
 * (a sender escapes for where it posts). Formats and time zones as a Slack
 * message's. `{{item.x}}` reads `item` when given.
 */
export function fillValues(s, payload, { timeZone, item } = {}) {
  const data = payload && typeof payload === 'object' ? payload : {}
  const zone = timeZone && knownZone(timeZone) ? timeZone : SLACK_TIME_ZONE
  const read = (path) => {
    if (item !== undefined && (path === 'item' || path.startsWith('item.'))) return path === 'item' ? item : getAtPath(item, path.slice(5))
    return getAtPath(data, path)
  }
  return String(s == null ? '' : s).replace(VALUE_TOKEN, (m, path, format) => shown(read(path), format, zone))
}

// ── THE BLOCKS ───────────────────────────────────────────────────────────
// Each: label and group (the palette), properties (its panel, the shape the
// email's are in), defaults, check(props, err) and make(props, fill) → Block
// Kit blocks (a list: "list" may make none). `fill` is the filler of
// fillSlack: fill.text(s) (mrkdwn: marks converted, values escaped),
// fill.plain(s) (plain_text), fill.url(s, picture?) and fill.list(path).

function checkText(p, err, key, label, max = MAX_SLACK_TEXT) {
  if (typeof p[key] !== 'string' || !p[key].trim()) err(key, `${label} cannot be empty`)
  else if (p[key].length > max) err(key, `must be under ${max} characters — Slack's limit`)
}
const isLink = (v) => { const s = typeof v === 'string' ? v.trim() : ''; return Boolean(s && (TOKEN_START.test(s) || safeHref(s))) }
const isPicture = (v) => { const s = typeof v === 'string' ? v.trim() : ''; return Boolean(s && (TOKEN_START.test(s) || /^https?:\/\//i.test(s))) }

export const SLACK_BLOCKS = {
  header: {
    label: 'Heading',
    group: 'Text',
    properties: [{ path: 'props.text', label: 'Words', type: 'line', help: 'Large and bold, on a line of its own. No marks or links: Slack shows a heading as plain words.' }],
    defaults: { text: 'New order {{order_id}}' },
    check: (p, err) => checkText(p, err, 'text', 'A heading', MAX_SLACK_HEADER),
    make: (p, fill) => [{ type: 'header', text: { type: 'plain_text', text: cut(fill.plain(p.text), MAX_SLACK_HEADER), emoji: true } }]
  },

  text: {
    label: 'Text',
    group: 'Text',
    properties: [{ path: 'props.text', label: 'Words', type: 'words', help: '**bold**, _slanted_, [words](https://…) for a link; a new line is a new line.' }],
    defaults: { text: 'Amount: **{{amount|money}}**' },
    check: (p, err) => checkText(p, err, 'text', 'A text block'),
    make: (p, fill) => [{ type: 'section', text: { type: 'mrkdwn', text: cut(fill.text(p.text), MAX_SLACK_TEXT) } }]
  },

  fields: {
    label: 'Fields',
    group: 'Text',
    properties: [{ path: 'props.fields', label: 'Fields', type: 'pairs', help: 'Shown two to a row: a name in bold, its value under it. Up to 10.' }],
    defaults: { fields: [{ label: 'Order', value: '{{order_id}}' }, { label: 'Amount', value: '{{amount|money}}' }] },
    check(p, err) {
      if (!Array.isArray(p.fields) || !p.fields.length) err('fields', 'needs at least one field')
      else if (p.fields.length > MAX_SLACK_FIELDS) err('fields', `must be ${MAX_SLACK_FIELDS} or fewer — Slack's limit`)
      else p.fields.forEach((f, i) => {
        if (!f || typeof f.label !== 'string' || !f.label.trim()) err(`fields[${i}].label`, 'needs a name')
        if (!f || typeof f.value !== 'string' || !f.value.trim()) err(`fields[${i}].value`, 'needs a value')
      })
    },
    make: (p, fill) => [{
      type: 'section',
      fields: (p.fields || []).map((f) => ({ type: 'mrkdwn', text: cut(`*${fill.text(f.label)}*\n${fill.text(f.value) || '—'}`, 2000) }))
    }]
  },

  list: {
    label: 'Each item',
    group: 'Text',
    properties: [
      { path: 'props.items', label: 'The list', type: 'listPath', help: 'A list in what the sender posts, e.g. the order\'s items.' },
      { path: 'props.text', label: 'A line for each item', type: 'line', help: '{{item.name}} is this item\'s name. A list of 20 shows 20 lines.' },
      { path: 'props.max', label: 'At most (lines)', type: 'number', help: `Then "and 5 more". Empty = ${MAX_LIST_ITEMS}.` }
    ],
    defaults: { items: '', text: '• {{item.name}} × {{item.quantity}}' },
    check(p, err) {
      if (typeof p.items !== 'string' || !/^[A-Za-z_][\w.-]*$/.test(p.items.trim())) err('items', 'choose the list, from the sample')
      checkText(p, err, 'text', 'The line for each item', 500)
      if (p.max !== undefined && p.max !== null && p.max !== '' && !(Number.isInteger(Number(p.max)) && Number(p.max) >= 1 && Number(p.max) <= MAX_LIST_ITEMS)) err('max', `must be 1 to ${MAX_LIST_ITEMS}`)
    },
    make(p, fill) {
      const all = fill.list(p.items)
      const max = Number(p.max) || MAX_LIST_ITEMS
      const lines = all.slice(0, max).map((item) => fill.text(p.text, { item }))
      if (all.length > max) lines.push(`_and ${all.length - max} more_`)
      return lines.length ? [{ type: 'section', text: { type: 'mrkdwn', text: cut(lines.join('\n'), MAX_SLACK_TEXT) } }] : []
    }
  },

  // A real Slack table (Block Kit "table"): a heading row, then one row per
  // item of a list. Cells are plain words (raw_text), so a value can draw no
  // marks or links. A column whose every cell is a number or an amount lines
  // up on the right; other columns wrap long words instead of cutting them.
  table: {
    label: 'Table',
    group: 'Text',
    properties: [
      { path: 'props.items', label: 'The list', type: 'listPath', help: 'A list in what the sender posts, e.g. the order\'s items. One row for each.' },
      { path: 'props.columns', label: 'Columns', type: 'columns', help: 'A heading, and what goes under it for each item: {{item.name}}, {{item.price|money}}. Numbers line up on the right.' },
      { path: 'props.max', label: 'At most (rows)', type: 'number', help: `Then "and 5 more". Empty = ${MAX_TABLE_ROWS}, Slack's limit.` }
    ],
    defaults: { items: '', columns: [{ label: 'Item', value: '{{item.name}}' }, { label: 'Quantity', value: '{{item.quantity}}' }] },
    check(p, err) {
      if (typeof p.items !== 'string' || !/^[A-Za-z_][\w.-]*$/.test(p.items.trim())) err('items', 'choose the list, from the sample')
      if (!Array.isArray(p.columns) || !p.columns.length) err('columns', 'needs at least one column')
      else if (p.columns.length > MAX_TABLE_COLUMNS) err('columns', `must be ${MAX_TABLE_COLUMNS} or fewer — Slack's limit`)
      else p.columns.forEach((c, i) => {
        if (!c || typeof c.label !== 'string' || !c.label.trim()) err(`columns[${i}].label`, 'needs a heading')
        else if (c.label.length > 100) err(`columns[${i}].label`, 'must be under 100 characters')
        if (!c || typeof c.value !== 'string' || !c.value.trim()) err(`columns[${i}].value`, 'needs what goes under it, e.g. {{item.name}}')
        else if (c.value.length > 500) err(`columns[${i}].value`, 'must be under 500 characters')
      })
      if (p.max !== undefined && p.max !== null && p.max !== '' && !(Number.isInteger(Number(p.max)) && Number(p.max) >= 1 && Number(p.max) <= MAX_TABLE_ROWS)) err('max', `must be 1 to ${MAX_TABLE_ROWS}`)
    },
    make(p, fill) {
      const all = fill.list(p.items)
      const cols = Array.isArray(p.columns) ? p.columns : []
      if (!all.length || !cols.length) return []
      const heads = cols.map((c) => cut(fill.plain(c.label).trim(), 100) || ' ')
      // Rows until the count or Slack's characters run out — the heading and
      // the "and N more" row kept room for.
      let used = heads.join('').length + 40
      const rows = []
      for (const item of all.slice(0, Number(p.max) || MAX_TABLE_ROWS)) {
        const row = cols.map((c) => cut(fill.plain(c.value, { item }).replace(/\s+/g, ' ').trim(), 500))
        const size = row.join('').length
        if (used + size > MAX_TABLE_CHARS) break
        used += size
        rows.push(row)
      }
      const more = all.length - rows.length
      const numeric = cols.map((_, j) => rows.some((r) => r[j]) && rows.every((r) => !r[j] || NUMBERISH.test(r[j])))
      const cell = (text) => ({ type: 'raw_text', text: text || ' ' })
      return [{
        type: 'table',
        column_settings: numeric.map((n) => (n ? { align: 'right' } : { is_wrapped: true })),
        rows: [
          heads.map((text) => ({ type: 'rich_text', elements: [{ type: 'rich_text_section', elements: [{ type: 'text', text, style: { bold: true } }] }] })),
          ...rows.map((r) => r.map((t) => cell(t || '—'))),
          ...(more > 0 ? [cols.map((_, j) => cell(j === 0 ? `and ${more} more` : ''))] : [])
        ]
      }]
    }
  },

  image: {
    label: 'Picture',
    group: 'Media',
    properties: [
      { path: 'props.src', label: 'Picture address', type: 'line', help: 'Where the picture is on the web (https://…), or a {{value}} that holds one.' },
      { path: 'props.alt', label: 'Describe the picture', type: 'line', help: 'Read out by screen readers, and shown when it cannot load' },
      { path: 'props.title', label: 'Title above it', type: 'line', help: 'Optional' }
    ],
    defaults: { src: '', alt: '' },
    check(p, err) {
      if (!isPicture(p.src)) err('src', 'needs the picture\'s web address (https://…) or a {{value}}')
      if (typeof p.alt !== 'string' || !p.alt.trim()) err('alt', 'needs words that say what the picture shows')
    },
    make(p, fill) {
      const src = fill.url(p.src, true)
      if (!src) return []
      const title = fill.plain(p.title || '')
      return [{ type: 'image', image_url: src, alt_text: cut(fill.plain(p.alt) || 'picture', 2000), ...(title ? { title: { type: 'plain_text', text: cut(title, 2000) } } : {}) }]
    }
  },

  buttons: {
    label: 'Buttons',
    group: 'Actions',
    properties: [{ path: 'props.buttons', label: 'Buttons', type: 'linkButtons', help: `Each opens a web address, e.g. "Track shipment" → {{tracking_url}}. Up to ${MAX_SLACK_BUTTONS}.` }],
    defaults: { buttons: [{ label: 'Open', href: '' }] },
    check(p, err) {
      if (!Array.isArray(p.buttons) || !p.buttons.length) err('buttons', 'needs at least one button')
      else if (p.buttons.length > MAX_SLACK_BUTTONS) err('buttons', `must be ${MAX_SLACK_BUTTONS} or fewer`)
      else p.buttons.forEach((b, i) => {
        if (!b || typeof b.label !== 'string' || !b.label.trim()) err(`buttons[${i}].label`, 'needs its words')
        else if (b.label.length > 75) err(`buttons[${i}].label`, 'must be under 75 characters — Slack\'s limit')
        if (!b || !isLink(b.href)) err(`buttons[${i}].href`, 'needs where it goes — a web address (https://…) or a {{value}}')
        if (b && b.style !== undefined && b.style !== '' && !['primary', 'danger'].includes(b.style)) err(`buttons[${i}].style`, 'must be primary or danger')
      })
    },
    make(p, fill) {
      const elements = (p.buttons || []).map((b, i) => {
        const url = fill.url(b.href)
        if (!url) return null
        return { type: 'button', action_id: `open_${i}`, text: { type: 'plain_text', text: cut(fill.plain(b.label), 75), emoji: true }, url, ...(b.style ? { style: b.style } : {}) }
      }).filter(Boolean)
      return elements.length ? [{ type: 'actions', elements }] : []
    }
  },

  divider: {
    label: 'Divider',
    group: 'Layout',
    properties: [],
    defaults: {},
    check: () => {},
    make: () => [{ type: 'divider' }]
  },

  context: {
    label: 'Small print',
    group: 'Layout',
    properties: [{ path: 'props.text', label: 'Words', type: 'words', help: 'Small grey words, e.g. "Sent by Shiprocket at {{updated_at|datetime}}".' }],
    defaults: { text: 'From {{source}}' },
    check: (p, err) => checkText(p, err, 'text', 'Small print'),
    make: (p, fill) => [{ type: 'context', elements: [{ type: 'mrkdwn', text: cut(fill.text(p.text), MAX_SLACK_TEXT) }] }]
  }
}

function cut(s, max) {
  const t = String(s == null ? '' : s)
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}

/** The message's own settings, for the panel when no block is selected. */
export const SLACK_SETTINGS = [
  { path: 'name', label: 'Name', type: 'line' },
  { path: 'text', label: 'Notification line', type: 'line', help: 'What a phone\'s notification and Slack\'s sidebar show. Also what is read when the blocks cannot be shown.' },
  { path: 'color', label: 'Bar colour', type: 'color', help: 'Optional: a coloured bar down the message\'s left edge (green for paid, red for a return).' },
  { path: 'timeZone', label: 'Time zone', type: 'line', help: `For times the sender sends with a zone (…Z, …+05:30). Empty = ${'Asia/Kolkata'}. A time sent with no zone is shown as written.` }
]

/** The palette: [{ group, types: [{ type, label }] }]. */
export function slackBlockGroups(blocks = SLACK_BLOCKS) {
  const groups = []
  Object.entries(blocks).forEach(([type, b]) => {
    const name = b.group || 'More'
    let g = groups.find((x) => x.group === name)
    if (!g) groups.push((g = { group: name, types: [] }))
    g.types.push({ type, label: b.label || type })
  })
  return groups
}

// ── THE DOCUMENT AND ITS CHANGES ─────────────────────────────────────────
// The same edits as an email's (one copy, email.js): the blocks are a list
// top to bottom; a Slack message has no columns.

/** A new message: no blocks yet. */
export function createSlack({ id, name, text = '', sample } = {}) {
  return { kind: SLACK_KIND, version: SLACK_VERSION, id, name, text, ...(sample !== undefined ? { sample } : {}), blocks: [] }
}

/** Add a block of `type` after `where.after`, or at the end. → { doc, id } */
export function addSlackBlock(doc, type, where = {}, blocks = SLACK_BLOCKS) {
  if (!blocks[type]) throw new Error(`Unknown Slack block "${type}"`)
  if (where.into) throw new Error('A Slack message has no columns')
  return addAny(doc, type, where, blocks)
}

export { setBlockProps as setSlackBlockProps, moveBlock as moveSlackBlock, removeBlock as removeSlackBlock, copyBlock as copySlackBlock, findBlock as findSlackBlock }

/** name, text, color, sample. */
export function setSlackProperty(doc, key, value) {
  const next = { ...doc }
  if (value === undefined || value === '' || value === null) {
    if (key === 'color' || key === 'sample' || key === 'timeZone') { delete next[key]; return next }
  }
  next[key] = value
  return next
}

// ── CHECKING ─────────────────────────────────────────────────────────────

/** → { ok, errors: [{ path, message }] } */
export function validateSlack(doc, blocks = SLACK_BLOCKS) {
  const errors = []
  const err = (path, message) => errors.push({ path, message })
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, errors: [{ path: '', message: 'A Slack message must be an object' }] }
  if (doc.kind !== SLACK_KIND) err('kind', `must be "${SLACK_KIND}"`)
  if (doc.version !== SLACK_VERSION) err('version', `must be ${SLACK_VERSION}`)
  if (typeof doc.id !== 'string' || !SLACK_ID.test(doc.id)) err('id', 'must contain only letters, digits, _ and -')
  if (typeof doc.name !== 'string' || !doc.name.trim()) err('name', 'must say which message this is, e.g. "Shipment update"')
  if (typeof doc.text !== 'string' || !doc.text.trim()) err('text', 'cannot be empty — it is what a phone\'s notification shows')
  else if (doc.text.length > MAX_SLACK_LINE) err('text', `must be under ${MAX_SLACK_LINE} characters`)
  if (doc.color !== undefined && !COLOR.test(String(doc.color))) err('color', 'must be a colour like #22c55e')
  if (doc.timeZone !== undefined && !(typeof doc.timeZone === 'string' && knownZone(doc.timeZone))) err('timeZone', 'must be a time zone like Asia/Kolkata')
  if (doc.sample !== undefined) {
    if (!doc.sample || typeof doc.sample !== 'object') err('sample', 'must be what the sender posts: an object or a list')
    else if (JSON.stringify(doc.sample).length > MAX_SAMPLE_BYTES) err('sample', `must be under ${MAX_SAMPLE_BYTES / 1024} KB`)
  }
  if (!Array.isArray(doc.blocks)) { err('blocks', 'must be a list of blocks'); return { ok: false, errors } }
  if (!doc.blocks.length) err('blocks', 'add at least one block')
  if (doc.blocks.length > MAX_SLACK_BLOCKS) err('blocks', `must be ${MAX_SLACK_BLOCKS} blocks or fewer — Slack's limit`)
  const seen = new Set()
  doc.blocks.forEach((b, i) => {
    const path = `blocks[${i}]`
    if (!b || typeof b !== 'object') { err(path, 'must be a block: { id, type, props }'); return }
    if (typeof b.id !== 'string' || !b.id) err(`${path}.id`, 'must be a non-empty string')
    else if (seen.has(b.id)) err(`${path}.id`, `"${b.id}" is used twice`)
    else seen.add(b.id)
    const def = blocks[b.type]
    if (!def) { err(`${path}.type`, `"${b.type}" is not a block: ${Object.keys(blocks).join(', ')}`); return }
    if (!b.props || typeof b.props !== 'object') { err(`${path}.props`, 'must be an object'); return }
    def.check(b.props, (key, message) => err(`${path}.props.${key}`, message))
  })
  formatProblems([doc.text, doc.blocks], 'blocks').forEach((e) => err(e.path, e.message))
  return { ok: errors.length === 0, errors }
}

/** validateSlack's errors by block id; the message's own under '_message'. */
export function slackErrorsByBlock(doc, errors) {
  const out = {}
  ;(errors || []).forEach((e) => {
    const m = /^blocks\[(\d+)\]\.?(.*)$/.exec(e.path)
    const block = m && doc && Array.isArray(doc.blocks) ? doc.blocks[Number(m[1])] : null
    const key = block && block.id ? block.id : '_message'
    ;(out[key] = out[key] || []).push({ ...e, field: m ? m[2].replace(/^props\./, '') : e.path })
  })
  return out
}

// ── VALUES ───────────────────────────────────────────────────────────────

/** The {{values}} a message uses, in order: [{ path, format }]. `item.` ones are a list's. */
export function slackValues(doc) {
  const out = []
  const walk = (v) => {
    if (typeof v === 'string') {
      for (const m of v.matchAll(VALUE_TOKEN)) if (!out.some((x) => x.path === m[1] && x.format === (m[2] || null))) out.push({ path: m[1], format: m[2] || null })
    } else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk([doc && doc.text, doc && doc.blocks])
  return out
}

/**
 * What a sample holds, for the designer to offer as you type:
 * [{ path, value, list }] — `list: true` for a list (offered to "Each item"),
 * and its first item's own values as `item.<x>` with `of: <list path>`.
 * Depth and count are capped: a sample can be big.
 */
export function samplePaths(sample, { max = 300, depth = 6 } = {}) {
  const out = []
  const walk = (v, path, level, of) => {
    if (out.length >= max || level > depth) return
    if (Array.isArray(v)) {
      if (path) out.push({ path, value: `${v.length} item${v.length === 1 ? '' : 's'}`, list: true, ...(of ? { of } : {}) })
      if (!of && path && v.length && v[0] && typeof v[0] === 'object' && !Array.isArray(v[0])) walk(v[0], 'item', level + 1, path)
      return
    }
    if (v && typeof v === 'object') {
      Object.keys(v).forEach((k) => {
        if (!/^[A-Za-z_][\w-]*$/.test(k)) return
        walk(v[k], path ? `${path}.${k}` : k, level + 1, of)
      })
      return
    }
    if (path) out.push({ path, value: v === null || v === undefined ? '' : String(v).slice(0, 80), ...(of ? { of } : {}) })
  }
  walk(sample, '', 0, null)
  return out
}

/** A value at a path of what was posted (`items.0.sku` reads a list's first). */
export function valueAt(payload, path) {
  return getAtPath(payload, path)
}

/**
 * Whether "only when" holds for what was posted. Rules are @xeplr/rules'
 * ({ field, op, value }) with `field` a path: `current_status`, `order.total`.
 * No rules: always.
 */
export function slackWhen(rules, payload) {
  if (!Array.isArray(rules) || !rules.length) return true
  const record = {}
  rules.forEach((r) => { if (r && typeof r.field === 'string') record[r.field] = getAtPath(payload, r.field) })
  return conditionMet(rules, record)
}

// ── THE MESSAGE ──────────────────────────────────────────────────────────

const escapeSlack = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function shown(v, format, timeZone) {
  if (v === undefined || v === null) return ''
  const f = format && SLACK_FORMATS[format]
  if (f) {
    const made = f.run(v, SLACK_LOCALE, timeZone)
    if (made !== null && made !== undefined) return String(made)
  }
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

function badValue(what, url) {
  const e = new Error(`A value made ${what} Slack cannot open: "${String(url).slice(0, 100)}"`)
  e.code = 'SLACK_BAD_VALUE'
  return e
}

/**
 * The message Slack is sent, for what was posted: { text, blocks } (with
 * `attachments: [{ color, blocks }]` instead of blocks when the message has a
 * bar colour — Slack draws the bar only around an attachment).
 *
 * Refuses (throws, `.errors`) a document validateSlack refuses, and a link or
 * picture a value made that Slack cannot open (SLACK_BAD_VALUE). With
 * `draft: true` — the designer's preview — nothing is refused: a block that
 * is not finished is left out and named in `problems`, a bad link is dropped.
 *
 * @returns { text, blocks?, attachments?, problems: [{ id, message }] }
 */
export function fillSlack(doc, payload, { draft = false, blocks: registry = SLACK_BLOCKS } = {}) {
  const checked = validateSlack(doc, registry)
  if (!checked.ok && !draft) {
    const e = new Error(`The Slack message cannot be sent as it is: ${checked.errors.map((x) => `${x.path} ${x.message}`).join('; ')}`)
    e.code = 'SLACK_INVALID'
    e.errors = checked.errors
    throw e
  }
  const problems = []
  const byBlock = draft ? slackErrorsByBlock(doc, checked.errors) : {}
  const data = payload && typeof payload === 'object' ? payload : {}
  const zone = doc && doc.timeZone && knownZone(doc.timeZone) ? doc.timeZone : SLACK_TIME_ZONE

  const read = (path, scope) => {
    if (scope && scope.item !== undefined && (path === 'item' || path.startsWith('item.'))) return path === 'item' ? scope.item : getAtPath(scope.item, path.slice(5))
    return getAtPath(data, path)
  }
  const fillPlain = (s, scope) => fillValues(s, data, { timeZone: zone, item: scope ? scope.item : undefined })
  const fillUrl = (s, picture, scope) => {
    const given = String(s == null ? '' : s).trim()
    const url = fillPlain(given, scope).trim()
    if (!url) return null
    const ok = picture ? /^https?:\/\//i.test(url) : Boolean(safeHref(url))
    if (ok) return url
    if (draft) { problems.push({ id: null, message: `${picture ? 'A picture address' : 'A link'} came out as "${url.slice(0, 80)}" — Slack cannot open it` }); return null }
    throw badValue(picture ? 'a picture address' : 'a link', url)
  }
  // Our marks → Slack's, on the WRITTEN text; values go in after, escaped.
  const fillText = (s, scope) => {
    const text = String(s == null ? '' : s).replace(/\r\n?/g, '\n')
    const parts = []
    let last = 0
    const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g
    let m
    while ((m = LINK.exec(text))) {
      parts.push(marks(text.slice(last, m.index), scope))
      const url = fillUrl(m[2], false, scope)
      const words = marks(m[1], scope)
      parts.push(url ? `<${url.replace(/[<>|]/g, encodeURIComponent)}|${words.replace(/[|]/g, '¦')}>` : words)
      last = m.index + m[0].length
    }
    parts.push(marks(text.slice(last), scope))
    return parts.join('')
  }
  const marks = (s, scope) => {
    const written = escapeSlack(s).replace(/\*\*([^*\n]+)\*\*/g, '\u0001$1\u0001')
    return written
      .replace(VALUE_TOKEN, (m0, path, format) => escapeSlack(shown(read(path, scope), format, zone)).replace(/\u0001/g, ''))
      // A bold value that came out empty leaves no ** behind.
      .replace(/\u0001\u0001/g, '')
      .replace(/\u0001/g, '*')
  }
  const fillList = (path) => {
    const v = getAtPath(data, String(path || '').trim())
    return Array.isArray(v) ? v : []
  }
  const filler = { text: fillText, plain: fillPlain, url: fillUrl, list: fillList }

  const made = []
  ;(Array.isArray(doc && doc.blocks) ? doc.blocks : []).forEach((b) => {
    const def = b && registry[b.type]
    const own = draft && b ? byBlock[b.id] : null
    if (!def || (own && own.length)) {
      if (draft) problems.push({ id: b && b.id, message: `${def ? def.label : 'Unknown block'}: ${own && own.length ? own.map((x) => x.message).join('; ') : `"${b && b.type}" is not a block`}` })
      return
    }
    // Each block makes at most one of Slack's, so our id is its block_id.
    def.make(b.props || {}, filler).forEach((k) => made.push({ ...k, block_id: b.id }))
  })
  const text = cut(fillPlain(doc && doc.text), MAX_SLACK_LINE)
  const out = { text, problems }
  if (doc && doc.color && COLOR.test(String(doc.color))) out.attachments = [{ color: doc.color, blocks: made }]
  else out.blocks = made
  return out
}
