// THE EMAIL DOCUMENT — an email designed the way a screen is, and the HTML a
// mail client can show. Pure and immutable: no React, no storage, no sending
// (that is @xeplr/email's, which calls emailHtml() here at send time — one
// copy of this code for the designer's preview and for the send).
//
//   {
//     kind: 'xeplr-email', version: 1,
//     id: 'win_back_1', name: 'Win-back, first mail',
//     subject: 'We miss you, {{firstName}}',
//     preheader?: 'A little something for coming back',   ← the grey line after the subject in an inbox
//     track?: true,                        ← count opens and clicks of every copy, whoever sends it
//                                            (@xeplr/email). New emails start with it on; one made
//                                            before the switch has none = not tracked
//     style?: { width, font, fontSize, color, linkColor, background, contentBackground, padding },
//     blocks: [ { id, type, props } ]      ← top to bottom
//     sample?: { firstName: 'Asha', … }    ← made-up values to design against: the preview
//                                            and "Send a test" are filled with them (never sent)
//   }
//
// ── WHY BLOCKS, NOT THE CANVAS ───────────────────────────────────────────
// A screen places controls where they were drawn. Outlook on Windows renders
// mail through Word, which ignores positioning, flexbox and grid; a phone has
// a third of the width. So an email is a column of blocks, each as tall as its
// content, and `columns` is the only way to put things side by side — two or
// three, which stack on a phone by themselves (no media query: Gmail's apps
// drop <style>). The HTML is tables with inline styles, the one layout every
// mail client still draws the same.
//
// ── VALUES ───────────────────────────────────────────────────────────────
// `{{firstName}}` in the subject, any text or a link stays as written in what
// emailHtml makes; fillEmail() puts one recipient's values in at send time
// (escaped; a link value must make a link). Single braces are left alone.
//
// ── BLOCKS FROM THE HOST ─────────────────────────────────────────────────
// withBlocks({ form: { label, defaults, html, text, check } }) adds a block
// type the way withControls adds a control. The paid suite adds its Form block
// like that; nothing here knows about forms.

import { safeHref } from './details.js'
import { getAtPath } from './propertyPath.js'

/** The largest sample a design may keep (an email's, a Slack or text message's). */
export const MAX_SAMPLE_BYTES = 256 * 1024

export const EMAIL_KIND = 'xeplr-email'
export const EMAIL_VERSION = 1

/** Px. The width most mail clients show without scrolling; 480–800 allowed. */
export const EMAIL_WIDTH = 600
export const EMAIL_WIDTH_MIN = 480
export const EMAIL_WIDTH_MAX = 800

/** Fonts every mail client has, by name → the CSS stack it is sent as. */
export const EMAIL_FONTS = {
  Arial: 'Arial, Helvetica, sans-serif',
  Verdana: 'Verdana, Geneva, sans-serif',
  Tahoma: 'Tahoma, Geneva, sans-serif',
  'Trebuchet MS': "'Trebuchet MS', Helvetica, sans-serif",
  'Segoe UI': "'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  Georgia: 'Georgia, Times, serif',
  'Times New Roman': "'Times New Roman', Times, serif",
  'Courier New': "'Courier New', Courier, monospace"
}

export const EMAIL_STYLE_DEFAULTS = {
  width: EMAIL_WIDTH,
  font: 'Arial',
  fontSize: 16,
  color: '#1f2937',
  linkColor: '#2563eb',
  background: '#f4f4f5',
  contentBackground: '#ffffff',
  padding: 24
}

export const EMAIL_ALIGNS = ['left', 'center', 'right']
export const MAX_EMAIL_BLOCKS = 100
export const MAX_SUBJECT = 200
export const MAX_PREHEADER = 200
export const MAX_BLOCK_TEXT = 5000
/** Space above and below every block, px. */
export const BLOCK_GAP = 8

const EMAIL_ID = /^[A-Za-z0-9_-]+$/
const COLOR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i
const TOKEN_HREF = /^\{\{\s*[A-Za-z_][\w.]*\s*\}\}/
const HEADING_SIZES = { 1: 28, 2: 22, 3: 18 }

// ── TEXT AND ATTRIBUTES ──────────────────────────────────────────────────

/** Text for HTML: every character that could open markup is escaped. Braces stay. */
export function escapeHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * A link a block may carry: http(s), mailto:, tel:, or one that starts with a
 * {{value}} the sender fills in (a per-customer link). Anything else — a
 * javascript: link, a relative path a mail client cannot resolve — is null.
 */
export function emailHref(v) {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s) return null
  if (TOKEN_HREF.test(s)) return s
  return safeHref(s)
}

/** An image address: http(s) or a {{value}}. A mail client cannot read a file from the app. */
export function emailImageSrc(v) {
  const s = typeof v === 'string' ? v.trim() : ''
  if (!s) return null
  if (TOKEN_HREF.test(s)) return s
  return /^https?:\/\//i.test(s) ? s : null
}

/**
 * A text block's words as HTML. What the designer's text box allows, and no
 * more: a blank line starts a paragraph, a line break is a line break,
 * **bold**, and [words](link). Escaped first, so typed markup stays text.
 */
export function formatText(text, linkStyle) {
  const paragraphs = String(text == null ? '' : text).replace(/\r\n?/g, '\n').split(/\n{2,}/)
  return paragraphs.map((p) => {
    let html = escapeHtml(p)
    html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    html = html.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, words, raw) => {
      const href = emailHref(raw.replace(/&amp;/g, '&'))
      return href ? `<a href="${escapeHtml(href)}" target="_blank" style="${linkStyle}">${words}</a>` : words
    })
    return html.replace(/\n/g, '<br>')
  })
}

/** The same words as plain text: links as "words (link)", bold as the words. */
export function plainText(text) {
  return String(text == null ? '' : text)
    .replace(/\r\n?/g, '\n')
    .replace(/\*\*([^*\n]+)\*\*/g, '$1')
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, words, href) => (emailHref(href) ? `${words} (${href})` : words))
    .trim()
}

const css = (o) => Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '').map(([k, v]) => `${k}:${v}`).join(';')
const str = (v) => (typeof v === 'string' ? v : '')
const num = (v, d) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : d)
const pick = (v, list, d) => (list.includes(v) ? v : d)

// ── THE BLOCKS ───────────────────────────────────────────────────────────
// Each: label and group (the designer's palette), properties (its panel:
// { path, label, type, options?, help? }, the shape a control's are in),
// defaults (a new block's props), html(props, ctx) and text(props, ctx) (what it sends), and
// check(props, err, ctx) (what validateEmail refuses). ctx carries the
// email's style and the width this block has, in px.

function checkText(props, err, key, label) {
  if (typeof props[key] !== 'string' || !props[key].trim()) err(key, `${label} cannot be empty`)
  else if (props[key].length > MAX_BLOCK_TEXT) err(key, `must be under ${MAX_BLOCK_TEXT} characters`)
}
function checkAlign(props, err) {
  if (props.align !== undefined && !EMAIL_ALIGNS.includes(props.align)) err('align', `must be one of: ${EMAIL_ALIGNS.join(', ')}`)
}
function checkColor(props, err, key) {
  if (props[key] !== undefined && props[key] !== null && props[key] !== '' && !COLOR.test(props[key])) err(key, 'must be a colour like #1f2937')
}

// ── A TABLE OF ROWS: its spec, its cells, the table ──────────────────────
export const ROW_FORMATS = ['text', 'number', 'decimal', 'date']
const ROWS_SOURCE = /^[A-Za-z_][\w.]*$/
// What happens to the rows past "Show at most": counted, or the whole list
// attached as a file (the sender writes it: @xeplr/email emailRowFiles).
const ROWS_REST = [
  { value: 'count', label: 'Just say how many' },
  { value: 'xlsx', label: 'Attach the full list as Excel' },
  { value: 'csv', label: 'Attach the full list as CSV' }
]
const MAX_ROW_COLUMNS = 12
const MAX_ROWS_SHOWN = 200
const ROWS_MARK = /<!--xeplr-rows:([A-Za-z0-9%._~!*'()-]*)-->/g
const ROWS_TEXT_MARK = /\[\[xeplr-rows:([A-Za-z0-9%._~!*'()-]*)\]\]/g

function rowsSpec(p, ctx) {
  const style = (ctx && ctx.style) || {}
  return {
    source: str(p.source),
    columns: (Array.isArray(p.columns) ? p.columns : []).filter((c) => c && c.key).map((c) => ({
      key: String(c.key), label: str(c.label) || String(c.key), format: ROW_FORMATS.includes(c.format) ? c.format : 'text'
    })),
    max: Math.min(Math.max(parseInt(p.max, 10) || 10, 1), MAX_ROWS_SHOWN),
    rest: ROWS_REST.some((r) => r.value === p.rest) ? p.rest : 'count',
    empty: str(p.empty),
    font: (ctx && ctx.fontStack) || 'Arial, Helvetica, sans-serif',
    color: style.color || '#1f2937',
    size: style.fontSize || 15
  }
}

/** One cell as the reader sees it: numbers grouped, dates as "2 Nov 2026"; anything else as text. */
export function formatRowValue(value, format) {
  if (value === null || value === undefined || value === '') return ''
  if (format === 'number' || format === 'decimal') {
    const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
    if (!isFinite(n)) return String(value)
    return n.toLocaleString('en-US', format === 'decimal' ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 6 })
  }
  if (format === 'date') {
    const d = value instanceof Date ? value : new Date(String(value).length <= 10 ? `${value}T00:00:00Z` : value)
    if (isNaN(d.getTime())) return String(value)
    return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

/** The table, from the spec and the rows (null: a draft's stand-in rows). Email-safe: a table, inline styles. */
function rowsTableHtml(spec, rows) {
  const draft = rows === null
  const list = draft ? [null, null, null] : (Array.isArray(rows) ? rows : [])
  const font = css({ 'font-family': spec.font, 'font-size': `${Math.max(spec.size - 1, 12)}px`, color: spec.color, 'line-height': 1.4 })
  if (!draft && !list.length) return `<p style="${font};margin:0">${escapeHtml(spec.empty || 'Nothing to show.')}</p>`
  const right = (c) => (c.format === 'number' || c.format === 'decimal' ? 'right' : 'left')
  const head = spec.columns.map((c) => `<th align="${right(c)}" style="${css({ padding: '8px 10px', background: '#f3f4f6', 'font-weight': 700, 'text-align': right(c), 'border-bottom': '1px solid #e5e7eb' })}">${escapeHtml(c.label)}</th>`).join('')
  const shown = list.slice(0, spec.max)
  const body = shown.map((r) => '<tr>' + spec.columns.map((c) => {
    const cell = draft ? '…' : formatRowValue(r && typeof r === 'object' ? r[c.key] : undefined, c.format)
    return `<td align="${right(c)}" style="${css({ padding: '8px 10px', 'text-align': right(c), 'border-bottom': '1px solid #eef0f3', color: draft ? '#9ca3af' : spec.color })}">${escapeHtml(cell)}</td>`
  }).join('') + '</tr>').join('')
  const attached = spec.rest === 'xlsx' || spec.rest === 'csv'
  const more = draft ? `rows from ${spec.source || '(pick the rows)'}${attached ? ' — past the limit, the full list attached' : ''}`
    : (list.length > spec.max ? `and ${list.length - spec.max} more${attached ? ' — the full list is attached' : ''}` : '')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${font};border-collapse:collapse"><tr>${head}</tr>${body}</table>` +
    (more ? `<p style="${css({ margin: '6px 0 0', 'font-family': spec.font, 'font-size': '13px', color: '#6b7280' })}">${escapeHtml(more)}</p>` : '')
}

function rowsTableText(spec, rows) {
  const list = Array.isArray(rows) ? rows : []
  if (!list.length) return spec.empty || 'Nothing to show.'
  const lines = [spec.columns.map((c) => c.label).join(' · ')]
  list.slice(0, spec.max).forEach((r) => lines.push(spec.columns.map((c) => formatRowValue(r && typeof r === 'object' ? r[c.key] : undefined, c.format)).join(' · ')))
  if (list.length > spec.max) lines.push(`and ${list.length - spec.max} more${spec.rest === 'xlsx' || spec.rest === 'csv' ? ' — the full list is attached' : ''}`)
  return lines.join('\n')
}

/**
 * THE FILES A COPY CARRIES: each Table of rows set to attach the rest, whose
 * rows run past "Show at most", as { filename, format: 'xlsx' | 'csv',
 * columns: [{ key, label, format }], rows } — the sender writes and attaches
 * them (@xeplr/actions email-send). Two tables of one list get one name each.
 */
export function emailRowFiles(doc, values = {}) {
  const out = []
  const seen = {}
  const walk = (blocks) => (blocks || []).forEach((b) => {
    if (b && b.type === 'columns' && b.props && Array.isArray(b.props.columns)) b.props.columns.forEach((c) => walk(c && c.blocks))
    if (!b || b.type !== 'rows' || !b.props) return
    const spec = rowsSpec(b.props, null)
    if (spec.rest !== 'xlsx' && spec.rest !== 'csv') return
    const rows = values && Object.prototype.hasOwnProperty.call(values, spec.source) ? values[spec.source] : null
    if (!Array.isArray(rows) || rows.length <= spec.max) return
    const base = String(spec.source).replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'rows'
    seen[base] = (seen[base] || 0) + 1
    out.push({ filename: `${base}${seen[base] > 1 ? '_' + seen[base] : ''}.${spec.rest}`, format: spec.rest, columns: spec.columns, rows })
  })
  walk(doc && doc.blocks)
  return out
}

/** A filled copy's tables of rows put in: each marker → its table, from values[source]. */
function fillRows(text, values, mark, draw) {
  return text.replace(mark, (m, enc) => {
    let spec
    try { spec = JSON.parse(decodeURIComponent(enc)) } catch (e) { return '' }
    const rows = values && Object.prototype.hasOwnProperty.call(values, spec.source) ? values[spec.source] : []
    return draw(spec, rows)
  })
}

export const EMAIL_BLOCKS = {
  heading: {
    label: 'Heading',
    group: 'Text',
    properties: [
      { path: 'props.text', label: 'Words', type: 'line' },
      { path: 'props.level', label: 'Size', type: 'select', options: [{ value: 1, label: 'Large' }, { value: 2, label: 'Medium' }, { value: 3, label: 'Small' }] },
      { path: 'props.align', label: 'Align', type: 'select', options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }] },
      { path: 'props.color', label: 'Colour', type: 'color' }
    ],
    defaults: { text: 'Heading', level: 1, align: 'left' },
    html(p, ctx) {
      const level = pick(Number(p.level), [1, 2, 3], 1)
      const style = css({
        margin: 0, 'font-family': ctx.fontStack, 'font-size': `${num(p.size, HEADING_SIZES[level])}px`, 'line-height': 1.25,
        'mso-line-height-rule': 'exactly', 'font-weight': 700, color: p.color || ctx.style.color, 'text-align': pick(p.align, EMAIL_ALIGNS, 'left')
      })
      return `<h${level} style="${style}">${escapeHtml(p.text)}</h${level}>`
    },
    text: (p) => plainText(p.text),
    check(p, err) {
      checkText(p, err, 'text', 'A heading')
      if (p.level !== undefined && ![1, 2, 3].includes(Number(p.level))) err('level', 'must be 1, 2 or 3')
      if (p.size !== undefined && p.size !== null && !(num(p.size, 0) >= 12 && num(p.size, 0) <= 48)) err('size', 'must be 12 to 48 px')
      checkAlign(p, err)
      checkColor(p, err, 'color')
    }
  },

  text: {
    label: 'Text',
    group: 'Text',
    properties: [
      { path: 'props.text', label: 'Words', type: 'words', help: 'A blank line starts a new paragraph. **bold** for bold, [words](https://…) for a link.' },
      { path: 'props.align', label: 'Align', type: 'select', options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }] },
      { path: 'props.size', label: 'Text size (px)', type: 'number', help: 'Empty = the email\'s size' },
      { path: 'props.color', label: 'Colour', type: 'color' }
    ],
    defaults: { text: 'Write something here.', align: 'left' },
    html(p, ctx) {
      const style = css({
        margin: 0, 'font-family': ctx.fontStack, 'font-size': `${num(p.size, ctx.style.fontSize)}px`, 'line-height': 1.5,
        color: p.color || ctx.style.color, 'text-align': pick(p.align, EMAIL_ALIGNS, 'left')
      })
      const link = css({ color: ctx.style.linkColor, 'text-decoration': 'underline' })
      return formatText(p.text, link).map((html, i) => `<p style="${style}${i ? ';margin-top:12px' : ''}">${html}</p>`).join('')
    },
    text: (p) => plainText(p.text),
    check(p, err) {
      checkText(p, err, 'text', 'A text block')
      if (p.size !== undefined && p.size !== null && !(num(p.size, 0) >= 10 && num(p.size, 0) <= 32)) err('size', 'must be 10 to 32 px')
      checkAlign(p, err)
      checkColor(p, err, 'color')
    }
  },

  image: {
    label: 'Image',
    group: 'Media',
    properties: [
      { path: 'props.src', label: 'Picture address', type: 'line', help: 'Where the picture is on the web (https://…). A mail client cannot open a file from the app.' },
      { path: 'props.alt', label: 'Describe the picture', type: 'line', help: 'Shown instead of the picture when a mail client hides pictures' },
      { path: 'props.width', label: 'Width (px)', type: 'number', help: 'Empty = as wide as there is room' },
      { path: 'props.href', label: 'Opens when clicked', type: 'line', help: 'Optional: a web address' },
      { path: 'props.align', label: 'Align', type: 'select', options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }] }
    ],
    defaults: { src: '', alt: '', align: 'center' },
    html(p, ctx) {
      const width = Math.min(num(p.width, ctx.width), ctx.width)
      const img = `<img src="${escapeHtml(emailImageSrc(p.src))}" alt="${escapeHtml(p.alt)}" width="${width}" style="${css({
        display: 'block', width: '100%', 'max-width': `${width}px`, height: 'auto', border: 0, outline: 'none', 'text-decoration': 'none'
      })}">`
      const href = emailHref(p.href)
      const inner = href ? `<a href="${escapeHtml(href)}" target="_blank" style="text-decoration:none">${img}</a>` : img
      return table(`<tr><td align="${pick(p.align, EMAIL_ALIGNS, 'center')}">${inner}</td></tr>`)
    },
    text: (p) => (emailHref(p.href) ? `${p.alt} (${p.href.trim()})` : str(p.alt)),
    check(p, err) {
      if (!emailImageSrc(p.src)) err('src', 'needs the picture\'s web address (https://…) — a mail client cannot open a file from the app')
      if (typeof p.alt !== 'string' || !p.alt.trim()) err('alt', 'needs words that say what the picture shows — many mail clients hide pictures until asked, and show these instead')
      if (p.width !== undefined && p.width !== null && p.width !== '' && !(Number.isInteger(Number(p.width)) && Number(p.width) >= 16)) err('width', 'must be a whole number of pixels, 16 or more (empty = as wide as there is room)')
      if (p.href !== undefined && p.href !== null && p.href !== '' && !emailHref(p.href)) err('href', 'must be a web address (https://…), mailto: or tel:')
      checkAlign(p, err)
    }
  },

  button: {
    label: 'Button',
    group: 'Actions',
    properties: [
      { path: 'props.label', label: 'Words', type: 'line' },
      { path: 'props.href', label: 'Opens', type: 'line', help: 'A web address (https://…), mailto: or tel:' },
      { path: 'props.align', label: 'Align', type: 'select', options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }] },
      { path: 'props.fullWidth', label: 'As wide as the email', type: 'toggle' },
      { path: 'props.background', label: 'Button colour', type: 'color' },
      { path: 'props.color', label: 'Words colour', type: 'color' },
      { path: 'props.radius', label: 'Rounded corners (px)', type: 'number' }
    ],
    defaults: { label: 'Open', href: '', align: 'left', background: '#2563eb', color: '#ffffff', radius: 6 },
    html(p, ctx) {
      const radius = `${num(p.radius, 6)}px`
      const bg = p.background || '#2563eb'
      // The colour on the CELL as well as the link: Outlook pads neither a
      // link nor its border-radius, so the cell is the button there and the
      // link fills it everywhere else.
      const link = `<a href="${escapeHtml(emailHref(p.href))}" target="_blank" style="${css({
        display: 'inline-block', padding: '12px 24px', 'font-family': ctx.fontStack, 'font-size': `${ctx.style.fontSize}px`, 'font-weight': 600,
        'line-height': '20px', color: p.color || '#ffffff', 'text-decoration': 'none', 'border-radius': radius, background: bg,
        width: p.fullWidth ? '100%' : null, 'box-sizing': p.fullWidth ? 'border-box' : null, 'text-align': 'center'
      })}">${escapeHtml(p.label)}</a>`
      const button = `<table role="presentation" cellpadding="0" cellspacing="0" border="0"${p.fullWidth ? ' width="100%"' : ''}><tr><td align="center" bgcolor="${bg}" style="${css({ 'border-radius': radius, background: bg })}">${link}</td></tr></table>`
      return table(`<tr><td align="${pick(p.align, EMAIL_ALIGNS, 'left')}">${button}</td></tr>`)
    },
    text: (p) => `${p.label}: ${str(p.href).trim()}`,
    check(p, err) {
      checkText(p, err, 'label', 'A button\'s words')
      if (!emailHref(p.href)) err('href', 'needs where the button goes — a web address (https://…), mailto:, tel:, or a {{value}}')
      if (p.radius !== undefined && !(num(p.radius, -1) >= 0 && num(p.radius, -1) <= 40)) err('radius', 'must be 0 to 40 px')
      if (p.fullWidth !== undefined && typeof p.fullWidth !== 'boolean') err('fullWidth', 'must be true or false')
      checkAlign(p, err)
      checkColor(p, err, 'background')
      checkColor(p, err, 'color')
    }
  },

  // ANSWER BUTTONS — the reader answers a workflow from the mail: Yes / No,
  // Approve / Reject. Each button is a link to `answer:<words>`; a send that a
  // workflow waits on (@xeplr/email resumeKey) turns each into a tracked link,
  // and a real click wakes the waiting step with { answer: '<words>' }. Sent
  // with nothing waiting, @xeplr/email refuses it: the buttons would go nowhere.
  answers: {
    label: 'Answer buttons',
    group: 'Actions',
    properties: [
      { path: 'props.first', label: 'First answer', type: 'line', help: 'The words on the button, and the answer the workflow gets' },
      { path: 'props.second', label: 'Second answer', type: 'line' },
      { path: 'props.third', label: 'Third answer (optional)', type: 'line' },
      { path: 'props.align', label: 'Align', type: 'select', options: [{ value: 'left', label: 'Left' }, { value: 'center', label: 'Centre' }, { value: 'right', label: 'Right' }] },
      { path: 'props.radius', label: 'Rounded corners (px)', type: 'number' }
    ],
    defaults: { first: 'Yes', second: 'No', third: '', align: 'left', radius: 6 },
    html(p, ctx) {
      const radius = `${num(p.radius, 6)}px`
      const cells = answersOf(p).map((a, i) => {
        const bg = ANSWER_COLORS[i] || ANSWER_COLORS[ANSWER_COLORS.length - 1]
        const link = `<a href="${escapeHtml(answerHref(a))}" target="_blank" style="${css({
          display: 'inline-block', padding: '12px 24px', 'font-family': ctx.fontStack, 'font-size': `${ctx.style.fontSize}px`, 'font-weight': 600,
          'line-height': '20px', color: '#ffffff', 'text-decoration': 'none', 'border-radius': radius, background: bg, 'text-align': 'center'
        })}">${escapeHtml(a)}</a>`
        // Each its own small table in an inline-block: side by side while they
        // fit, the next one under when they do not (a phone) — the way columns
        // stack, with no media query. Outlook draws them one under another.
        return `<div style="${css({ display: 'inline-block', margin: '0 12px 12px 0', 'vertical-align': 'top' })}"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="${bg}" style="${css({ 'border-radius': radius, background: bg })}">${link}</td></tr></table></div>`
      })
      return table(`<tr><td align="${pick(p.align, EMAIL_ALIGNS, 'left')}" style="font-size:0;line-height:0">${cells.join('')}</td></tr>`)
    },
    text: (p) => `Answer: ${answersOf(p).join(' / ')} — with the buttons in this email.`,
    check(p, err) {
      checkText(p, err, 'first', 'The first answer')
      checkText(p, err, 'second', 'The second answer')
      if (p.third !== undefined && p.third !== null && p.third !== '' && (typeof p.third !== 'string' || p.third.length > MAX_ANSWER)) err('third', `must be words, under ${MAX_ANSWER} characters`)
      ;['first', 'second'].forEach((k) => { if (typeof p[k] === 'string' && p[k].length > MAX_ANSWER) err(k, `must be under ${MAX_ANSWER} characters`) })
      const seen = {}
      answersOf(p).forEach((a, i) => {
        const key = a.toLowerCase()
        if (seen[key]) err(['first', 'second', 'third'][i], 'two buttons cannot give the same answer')
        seen[key] = true
      })
      if (answersOf(p).some((a) => /\{\{/.test(a))) err('first', 'an answer is plain words, not a {{value}}')
      checkAlign(p, err)
      if (p.radius !== undefined && !(num(p.radius, -1) >= 0 && num(p.radius, -1) <= 40)) err('radius', 'must be 0 to 40 px')
    }
  },

  divider: {
    label: 'Divider',
    group: 'Layout',
    properties: [
      { path: 'props.color', label: 'Colour', type: 'color' },
      { path: 'props.thickness', label: 'Thickness (px)', type: 'number' }
    ],
    defaults: { color: '#e5e7eb', thickness: 1 },
    html: (p) => table(`<tr><td style="${css({ 'border-top': `${num(p.thickness, 1)}px solid ${p.color || '#e5e7eb'}`, 'font-size': 0, 'line-height': 0, height: '1px' })}">&nbsp;</td></tr>`),
    text: () => '----------',
    check(p, err) {
      if (p.thickness !== undefined && !(Number.isInteger(Number(p.thickness)) && Number(p.thickness) >= 1 && Number(p.thickness) <= 8)) err('thickness', 'must be 1 to 8 px')
      checkColor(p, err, 'color')
    }
  },

  space: {
    label: 'Space',
    group: 'Layout',
    properties: [
      { path: 'props.height', label: 'Height (px)', type: 'number' }
    ],
    defaults: { height: 24 },
    html: (p) => table(`<tr><td height="${num(p.height, 24)}" style="${css({ height: `${num(p.height, 24)}px`, 'font-size': 0, 'line-height': 0 })}">&nbsp;</td></tr>`),
    text: () => '',
    check(p, err) {
      if (!(Number.isInteger(Number(p.height)) && Number(p.height) >= 4 && Number(p.height) <= 200)) err('height', 'must be 4 to 200 px')
    }
  },

  // A TABLE OF ROWS (2026-12-12): a list the sender holds (a workflow's rows),
  // drawn as a table when each copy is made. Here it leaves a marker; fillEmail
  // turns it into the table from values[source], AFTER the {{values}} are in,
  // so nothing in a row is ever read as a value or as markup. A draft shows
  // the columns with stand-in rows.
  rows: {
    label: 'Table of rows',
    group: 'Data',
    properties: [
      { path: 'props.source', label: 'Rows', type: 'rowsSource', help: 'A list the sender holds: in a workflow, an earlier step\'s rows' },
      { path: 'props.columns', label: 'Columns', type: 'rowsColumns', help: 'Tick the columns to show; rename them for the reader' },
      { path: 'props.max', label: 'Show at most', type: 'number', help: 'The rest are counted under the table' },
      { path: 'props.rest', label: 'The rest', type: 'select', options: ROWS_REST },
      { path: 'props.empty', label: 'When there are no rows', type: 'line' }
    ],
    defaults: { source: '', columns: [], max: 10, rest: 'count', empty: 'Nothing to show.' },
    html(p, ctx) {
      const spec = rowsSpec(p, ctx)
      if (ctx.draft) return rowsTableHtml(spec, null)
      return `<!--xeplr-rows:${encodeURIComponent(JSON.stringify(spec))}-->`
    },
    text(p, ctx) {
      return `[[xeplr-rows:${encodeURIComponent(JSON.stringify(rowsSpec(p, ctx)))}]]`
    },
    check(p, err) {
      if (typeof p.source !== 'string' || !ROWS_SOURCE.test(p.source)) err('source', 'needs the list of rows to show')
      const cols = Array.isArray(p.columns) ? p.columns : []
      if (!cols.length) err('columns', 'needs at least one column')
      else if (cols.length > MAX_ROW_COLUMNS) err('columns', `may show at most ${MAX_ROW_COLUMNS} columns`)
      cols.forEach((c, i) => {
        if (!c || typeof c.key !== 'string' || !c.key) err(`columns[${i}].key`, 'needs the column it shows')
        if (c && c.label !== undefined && String(c.label).length > 60) err(`columns[${i}].label`, 'must be under 60 characters')
        if (c && c.format !== undefined && !ROW_FORMATS.includes(c.format)) err(`columns[${i}].format`, `must be one of: ${ROW_FORMATS.join(', ')}`)
      })
      if (p.max !== undefined && p.max !== null && p.max !== '' && !(Number.isInteger(Number(p.max)) && Number(p.max) >= 1 && Number(p.max) <= MAX_ROWS_SHOWN)) err('max', `must be a whole number from 1 to ${MAX_ROWS_SHOWN}`)
      if (p.empty !== undefined && String(p.empty).length > MAX_BLOCK_TEXT) err('empty', `must be under ${MAX_BLOCK_TEXT} characters`)
      if (p.rest !== undefined && !ROWS_REST.some((r) => r.value === p.rest)) err('rest', `must be one of: ${ROWS_REST.map((r) => r.value).join(', ')}`)
    }
  },

  columns: {
    label: 'Columns',
    group: 'Layout',
    container: true,
    properties: [
      { path: 'props.count', label: 'Columns', type: 'columnCount', options: [{ value: 2, label: 'Two' }, { value: 3, label: 'Three' }] },
      { path: 'props.gap', label: 'Space between (px)', type: 'number' }
    ],
    defaults: { columns: [{ blocks: [] }, { blocks: [] }], gap: 16 },
    // Side by side where there is room, one under another where there is
    // not — with no media query: each column is an inline-block no wider
    // than its share, so a narrow screen wraps them. Outlook ignores
    // inline-block; the [if mso] table puts them side by side there.
    html(p, ctx, renderList) {
      const cols = p.columns || []
      const gap = num(p.gap, 16)
      // Each column carries the gap on its right, and the row reaches one gap
      // past the edge, so the first column starts where the text above starts
      // and the last one's gap falls in the margin. Stacked on a phone, they
      // stay at the left edge like everything else.
      const share = Math.floor((ctx.width + gap) / cols.length)
      const inner = Math.max(share - gap, 40)
      const parts = cols.map((c, i) => {
        const body = renderList(c.blocks || [], { ...ctx, width: inner })
        const col = `<div style="${css({ display: 'inline-block', width: '100%', 'max-width': `${share}px`, 'vertical-align': 'top' })}">` +
          table(`<tr><td style="padding:0 ${gap}px 0 0">${table(body)}</td></tr>`) + '</div>'
        return (i === 0 ? '' : `<!--[if mso]></td><td width="${share}" valign="top"><![endif]-->`) + col
      })
      return `<div style="font-size:0;text-align:left;margin-right:-${gap}px">` +
        `<!--[if mso]><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td width="${share}" valign="top"><![endif]-->` +
        parts.join('') +
        '<!--[if mso]></td></tr></table><![endif]--></div>'
    },
    text: (p, ctx, textList) => (p.columns || []).map((c) => textList(c.blocks || [])).filter(Boolean).join('\n\n'),
    check(p, err) {
      if (!Array.isArray(p.columns) || p.columns.length < 2 || p.columns.length > 3) err('columns', 'must be two or three columns')
      if (p.gap !== undefined && !(num(p.gap, -1) >= 0 && num(p.gap, -1) <= 48)) err('gap', 'must be 0 to 48 px')
    }
  }
}

function table(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>`
}

/** The email's own settings, for the panel when no block is selected. */
export const EMAIL_SETTINGS = [
  { path: 'style.width', label: 'Width (px)', type: 'number', help: `${EMAIL_WIDTH_MIN}–${EMAIL_WIDTH_MAX}; 600 suits most mail clients` },
  { path: 'style.font', label: 'Font', type: 'select', options: Object.keys(EMAIL_FONTS).map((f) => ({ value: f, label: f })) },
  { path: 'style.fontSize', label: 'Text size (px)', type: 'number' },
  { path: 'style.color', label: 'Text colour', type: 'color' },
  { path: 'style.linkColor', label: 'Link colour', type: 'color' },
  { path: 'style.contentBackground', label: 'Email background', type: 'color' },
  { path: 'style.background', label: 'Around the email', type: 'color' },
  { path: 'style.padding', label: 'Space inside the edges (px)', type: 'number' }
]

// ── ANSWERS ──────────────────────────────────────────────────────────────
/** What an answer link starts with: `answer:<the words, encoded>`. */
export const ANSWER_PREFIX = 'answer:'
const MAX_ANSWER = 40
// First, second, third: go, stop, neither.
const ANSWER_COLORS = ['#16a34a', '#dc2626', '#4b5563']

/** A block's answers, in order, the empty third left out. */
function answersOf(p) {
  return ['first', 'second', 'third'].map((k) => (typeof p[k] === 'string' ? p[k].trim() : '')).filter(Boolean)
}

/** The link a button answering `words` carries. */
export function answerHref(words) {
  return ANSWER_PREFIX + encodeURIComponent(String(words))
}

/** The answer an `answer:` link gives, or null for any other link. */
export function answerOf(url) {
  const s = typeof url === 'string' ? url.trim() : ''
  if (s.slice(0, ANSWER_PREFIX.length).toLowerCase() !== ANSWER_PREFIX) return null
  try { return decodeURIComponent(s.slice(ANSWER_PREFIX.length)) || null } catch { return null }
}

/** Whether every send of this email counts opens and clicks (its Track switch). */
export function emailTracked(doc) {
  return Boolean(doc && doc.track === true)
}

/** Whether a document has Answer buttons anywhere (a send must be waited on). */
export function emailAsksAnswer(doc) {
  return emailBlocks(doc).some((e) => e.block && e.block.type === 'answers')
}

/** The blocks, with a host's own added (or one of ours replaced). */
export function withBlocks(extra, base = EMAIL_BLOCKS) {
  return { ...base, ...extra }
}

/** The palette: [{ group, types: [{ type, label }] }], in the order the blocks are listed. */
export function emailBlockGroups(blocks = EMAIL_BLOCKS) {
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

/** A new email: no blocks yet, the default look. */
export function createEmail({ id, name, subject = '', preheader = '' } = {}) {
  return { kind: EMAIL_KIND, version: EMAIL_VERSION, id, name, subject, preheader, track: true, style: { ...EMAIL_STYLE_DEFAULTS }, blocks: [] }
}

/** The email's look with every default filled in. */
export function emailStyle(doc) {
  return { ...EMAIL_STYLE_DEFAULTS, ...((doc && doc.style) || {}) }
}

/** Every block, columns' blocks included, with where it sits: [{ block, list, index, parentId, column }]. */
export function emailBlocks(doc) {
  const out = []
  const walk = (list, parentId, column) => (list || []).forEach((block, index) => {
    out.push({ block, list, index, parentId, column })
    if (block && block.props && Array.isArray(block.props.columns)) block.props.columns.forEach((c, ci) => walk(c && c.blocks, block.id, ci))
  })
  walk(doc && doc.blocks, null, null)
  return out
}

export function findBlock(doc, id) {
  const hit = emailBlocks(doc).find((x) => x.block && x.block.id === id)
  return hit || null
}

function nextBlockId(doc) {
  let n = 0
  emailBlocks(doc).forEach(({ block }) => {
    const m = /^b(\d+)$/.exec((block && block.id) || '')
    if (m) n = Math.max(n, Number(m[1]))
  })
  return `b${n + 1}`
}

// Rebuild the block lists with fn(list, parentId, column) → new list.
function mapLists(doc, fn) {
  const walk = (list, parentId, column) => fn(list, parentId, column).map((block) => {
    if (!block || !block.props || !Array.isArray(block.props.columns)) return block
    return { ...block, props: { ...block.props, columns: block.props.columns.map((c, ci) => ({ ...c, blocks: walk((c && c.blocks) || [], block.id, ci) })) } }
  })
  return { ...doc, blocks: walk(doc.blocks || [], null, null) }
}

/**
 * Add a block of `type`. Where: `after` a block's id (in that block's list),
 * `into: { id, column }` (the end of a columns block's column), or the end.
 * Columns cannot hold columns. → { doc, id }
 */
export function addBlock(doc, type, where = {}, blocks = EMAIL_BLOCKS) {
  const def = blocks[type]
  if (!def) throw new Error(`Unknown email block "${type}"`)
  const id = nextBlockId(doc)
  const block = { id, type, props: JSON.parse(JSON.stringify(def.defaults || {})) }
  if (where.into) {
    if (def.container) throw new Error('Columns cannot hold columns')
    const target = findBlock(doc, where.into.id)
    if (!target || !Array.isArray(target.block.props.columns) || !target.block.props.columns[where.into.column]) throw new Error(`No column ${where.into.column} in "${where.into.id}"`)
    return { doc: mapLists(doc, (list, parentId, column) => (parentId === where.into.id && column === where.into.column ? [...list, block] : list)), id }
  }
  if (where.after) {
    const at = findBlock(doc, where.after)
    if (!at) throw new Error(`No block "${where.after}"`)
    if (def.container && at.parentId) throw new Error('Columns cannot hold columns')
    return { doc: mapLists(doc, (list) => (list === at.list ? [...list.slice(0, at.index + 1), block, ...list.slice(at.index + 1)] : list)), id }
  }
  return { doc: { ...doc, blocks: [...(doc.blocks || []), block] }, id }
}

/** Change a block's props: a patch merged in (undefined removes a prop). */
export function setBlockProps(doc, id, patch) {
  return mapLists(doc, (list) => list.map((b) => {
    if (!b || b.id !== id) return b
    const props = { ...b.props, ...patch }
    Object.keys(patch).forEach((k) => { if (patch[k] === undefined) delete props[k] })
    return { ...b, props }
  }))
}

/**
 * Two or three columns. Going down to two keeps the third column's blocks:
 * they move to the end of the second, so nothing is lost by a click.
 */
export function setColumnCount(doc, id, count) {
  const at = findBlock(doc, id)
  if (!at || !Array.isArray(at.block.props.columns) || ![2, 3].includes(count)) return doc
  let cols = at.block.props.columns.map((c) => ({ ...c, blocks: [...((c && c.blocks) || [])] }))
  while (cols.length < count) cols.push({ blocks: [] })
  while (cols.length > count) {
    const gone = cols.pop()
    cols[cols.length - 1].blocks.push(...gone.blocks)
  }
  return setBlockProps(doc, id, { columns: cols })
}

/** Move a block up (-1) or down (+1) within its list; at an end it stays. */
export function moveBlock(doc, id, delta) {
  const at = findBlock(doc, id)
  if (!at) return doc
  const to = at.index + delta
  if (to < 0 || to >= at.list.length) return doc
  return mapLists(doc, (list) => {
    if (list !== at.list) return list
    const next = [...list]
    next.splice(at.index, 1)
    next.splice(to, 0, at.block)
    return next
  })
}

export function removeBlock(doc, id) {
  return mapLists(doc, (list) => list.filter((b) => !b || b.id !== id))
}

/** A copy right after the original, with new ids (a columns block's blocks too). → { doc, id } */
export function copyBlock(doc, id) {
  const at = findBlock(doc, id)
  if (!at) return { doc, id: null }
  let n = Number(nextBlockId(doc).slice(1))
  const fresh = (b) => {
    const copy = { ...b, id: `b${n++}`, props: JSON.parse(JSON.stringify(b.props || {})) }
    if (Array.isArray(copy.props.columns)) copy.props.columns = copy.props.columns.map((c) => ({ ...c, blocks: (c.blocks || []).map(fresh) }))
    return copy
  }
  const copy = fresh(at.block)
  return { doc: mapLists(doc, (list) => (list === at.list ? [...list.slice(0, at.index + 1), copy, ...list.slice(at.index + 1)] : list)), id: copy.id }
}

/** subject, preheader, track, name, description, sample, or style.<key>. No sample (undefined) takes it away. */
export function setEmailProperty(doc, key, value) {
  if (key.startsWith('style.')) return { ...doc, style: { ...(doc.style || {}), [key.slice(6)]: value } }
  if (key === 'sample' && value === undefined) { const next = { ...doc }; delete next.sample; return next }
  return { ...doc, [key]: value }
}

// ── CHECKING ─────────────────────────────────────────────────────────────

/** → { ok, errors: [{ path, message }] }, the shape validateDocument answers in. */
export function validateEmail(doc, blocks = EMAIL_BLOCKS) {
  const errors = []
  const err = (path, message) => errors.push({ path, message })
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, errors: [{ path: '', message: 'An email document must be an object' }] }
  if (doc.kind !== EMAIL_KIND) err('kind', `must be "${EMAIL_KIND}"`)
  if (doc.version !== EMAIL_VERSION) err('version', `must be ${EMAIL_VERSION}`)
  if (typeof doc.id !== 'string' || !EMAIL_ID.test(doc.id)) err('id', 'must contain only letters, digits, _ and -')
  if (typeof doc.name !== 'string' || !doc.name.trim()) err('name', 'must say which email this is, e.g. "Win-back, first mail"')
  if (typeof doc.subject !== 'string' || !doc.subject.trim()) err('subject', 'cannot be empty — it is what people see in their inbox')
  else if (doc.subject.length > MAX_SUBJECT) err('subject', `must be under ${MAX_SUBJECT} characters`)
  if (doc.preheader !== undefined && doc.preheader !== null && (typeof doc.preheader !== 'string' || doc.preheader.length > MAX_PREHEADER)) err('preheader', `must be text under ${MAX_PREHEADER} characters`)
  if (doc.track !== undefined && typeof doc.track !== 'boolean') err('track', 'must be true or false')
  if (doc.sample !== undefined) {
    if (!doc.sample || typeof doc.sample !== 'object') err('sample', 'must be made-up values to design against: an object { … }')
    else if (JSON.stringify(doc.sample).length > MAX_SAMPLE_BYTES) err('sample', `must be under ${MAX_SAMPLE_BYTES / 1024} KB`)
  }

  const s = doc.style || {}
  if (s.width !== undefined && !(Number.isInteger(s.width) && s.width >= EMAIL_WIDTH_MIN && s.width <= EMAIL_WIDTH_MAX)) err('style.width', `must be ${EMAIL_WIDTH_MIN} to ${EMAIL_WIDTH_MAX} px`)
  if (s.font !== undefined && !EMAIL_FONTS[s.font]) err('style.font', `must be one of: ${Object.keys(EMAIL_FONTS).join(', ')} — fonts every mail client has`)
  if (s.fontSize !== undefined && !(Number.isInteger(s.fontSize) && s.fontSize >= 12 && s.fontSize <= 24)) err('style.fontSize', 'must be 12 to 24 px')
  if (s.padding !== undefined && !(Number.isInteger(s.padding) && s.padding >= 0 && s.padding <= 64)) err('style.padding', 'must be 0 to 64 px')
  ;['color', 'linkColor', 'background', 'contentBackground'].forEach((k) => {
    if (s[k] !== undefined && !COLOR.test(s[k])) err(`style.${k}`, 'must be a colour like #1f2937')
  })

  if (!Array.isArray(doc.blocks)) {
    err('blocks', 'must be a list of blocks')
    return { ok: false, errors }
  }
  const seen = new Set()
  let count = 0
  const walk = (list, at, inColumn) => list.forEach((b, i) => {
    const path = `${at}[${i}]`
    count++
    if (!b || typeof b !== 'object') { err(path, 'must be a block: { id, type, props }'); return }
    if (typeof b.id !== 'string' || !b.id) err(`${path}.id`, 'must be a non-empty string')
    else if (seen.has(b.id)) err(`${path}.id`, `"${b.id}" is used twice`)
    else seen.add(b.id)
    const def = blocks[b.type]
    if (!def) { err(`${path}.type`, `"${b.type}" is not a block: ${Object.keys(blocks).join(', ')}`); return }
    if (!b.props || typeof b.props !== 'object') { err(`${path}.props`, 'must be an object'); return }
    if (def.container && inColumn) err(`${path}.type`, 'columns cannot hold columns')
    if (def.check) def.check(b.props, (key, message) => err(`${path}.props.${key}`, message), { blocks })
    if (def.container && Array.isArray(b.props.columns)) {
      b.props.columns.forEach((c, ci) => {
        if (!c || !Array.isArray(c.blocks)) err(`${path}.props.columns[${ci}].blocks`, 'must be a list of blocks')
        else walk(c.blocks, `${path}.props.columns[${ci}].blocks`, true)
      })
    }
  })
  walk(doc.blocks, 'blocks', false)
  if (count > MAX_EMAIL_BLOCKS) err('blocks', `must be ${MAX_EMAIL_BLOCKS} blocks or fewer`)
  return { ok: errors.length === 0, errors }
}

/**
 * validateEmail's errors, by the block they are about: { [id]: [{ path, field,
 * message }] }; ones about the email itself under '_email'.
 */
export function emailErrorsByBlock(doc, errors) {
  const out = {}
  ;(errors || []).forEach((e) => {
    let list = (doc && doc.blocks) || []
    let block = null
    let rest = e.path
    const re = /^(?:\.)?(blocks|props\.columns)\[(\d+)\]/
    let m
    while ((m = re.exec(rest))) {
      const i = Number(m[2])
      if (m[1] === 'blocks') block = list[i] || null
      else list = (block && block.props && block.props.columns && block.props.columns[i] && block.props.columns[i].blocks) || []
      rest = rest.slice(m[0].length)
      if (m[1] === 'props.columns') rest = rest.replace(/^\./, '')
    }
    const key = block && block.id ? block.id : '_email'
    ;(out[key] = out[key] || []).push({ ...e, field: rest.replace(/^\./, '') })
  })
  return out
}

// ── THE HTML ─────────────────────────────────────────────────────────────

/**
 * What the email sends: { subject, preheader, html, text }. {{values}} are
 * left in all four for the sender to fill. Refuses (throws, `.errors`) a
 * document validateEmail refuses — a half-drawn mail cannot be recalled.
 */
export function emailHtml(doc, { blocks = EMAIL_BLOCKS, draft = false } = {}) {
  const checked = validateEmail(doc, blocks)
  // A DRAFT is what the designer shows while it is being made: never refused,
  // each block marked with its id (data-block) so a click can select it, and a
  // block that is not finished drawn as a note saying what it still needs.
  // Never sent — emailHtml without draft refuses what this shows.
  const problems = draft ? emailErrorsByBlock(doc, checked.errors) : {}
  if (!checked.ok && !draft) {
    const e = new Error(`The email cannot be sent as it is: ${checked.errors.map((x) => `${x.path} ${x.message}`).join('; ')}`)
    e.code = 'EMAIL_INVALID'
    e.errors = checked.errors
    throw e
  }
  // A draft may hold a look that is out of range while it is being typed:
  // drawn with the defaults for those, so the preview never breaks.
  const style = draft ? draftStyle(doc) : emailStyle(doc)
  const fontStack = EMAIL_FONTS[style.font] || EMAIL_FONTS.Arial
  const contentWidth = style.width - 2 * style.padding

  const renderList = (list, ctx) => {
    if (draft && !list.length) return `<tr><td style="padding:${BLOCK_GAP}px 0">${draftNote('Empty — add blocks here', fontStack)}</td></tr>`
    return list.map((b) => {
      const def = b && blocks[b.type]
      const mark = draft && b ? ` data-block="${escapeHtml(b.id)}"` : ''
      const own = draft && b && (problems[b.id] || []).filter((e) => !/^props\.columns\[/.test(e.field))
      const inner = !def || (own && own.length)
        ? draftNote(`${def ? def.label : 'Unknown block'}: ${own && own.length ? own.map((e) => e.message).join('; ') : `"${b && b.type}" is not a block`}`, fontStack)
        : def.html(b.props, ctx, renderList)
      return `<tr><td${mark} style="padding:${BLOCK_GAP}px 0">${inner}</td></tr>`
    }).join('')
  }
  const textList = (list) => list.map((b) => {
    const def = b && blocks[b.type]
    if (!def || (draft && (problems[b.id] || []).some((e) => !/^props\.columns\[/.test(e.field)))) return ''
    return def.text ? def.text(b.props, { style }, textList) : ''
  }).filter((t) => t && t.trim()).join('\n\n')

  const ctx = { style, fontStack, width: contentWidth, draft }
  const preheader = str(doc.preheader)
  const body = renderList(doc.blocks || [], ctx)

  const html = '<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">' +
    '<html xmlns="http://www.w3.org/1999/xhtml" lang="en"><head>' +
    '<meta http-equiv="Content-Type" content="text/html; charset=UTF-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<meta name="x-apple-disable-message-reformatting">' +
    `<title>${escapeHtml(str(doc.subject))}</title></head>` +
    `<body style="${css({ margin: 0, padding: 0, background: style.background, '-webkit-text-size-adjust': '100%', '-ms-text-size-adjust': '100%' })}">` +
    (preheader ? `<div style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">${escapeHtml(preheader)}</div>` : '') +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${style.background}"><tr><td align="center" style="padding:24px 12px">` +
    `<!--[if mso]><table role="presentation" width="${style.width}" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${css({ 'max-width': `${style.width}px`, background: style.contentBackground })}">` +
    `<tr><td style="padding:${Math.max(style.padding - BLOCK_GAP, 0)}px ${style.padding}px">${table(body)}</td></tr></table>` +
    '<!--[if mso]></td></tr></table><![endif]-->' +
    '</td></tr></table></body></html>'

  return { subject: str(doc.subject), preheader, html, text: textList(doc.blocks || []) }
}

// ── FILLING IN THE VALUES, AT SEND TIME ──────────────────────────────────

const VALUE_TOKEN = /\{\{\s*([A-Za-z_][\w.]*)\s*\}\}/g

/** The {{values}} an email uses, in order of first appearance: what a sender must supply. */
export function emailValues(doc) {
  const found = []
  const walk = (v) => {
    if (typeof v === 'string') { for (const m of v.matchAll(VALUE_TOKEN)) if (!found.includes(m[1])) found.push(m[1]) }
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk([doc && doc.subject, doc && doc.preheader, doc && doc.blocks])
  // A table of rows needs its list too: a value, by name, like {{x}}.
  const rowsOf = (blocks) => (blocks || []).forEach((b) => {
    if (b && b.type === 'rows' && b.props && typeof b.props.source === 'string' && b.props.source && !found.includes(b.props.source)) found.push(b.props.source)
    if (b && b.props && Array.isArray(b.props.columns) && b.type === 'columns') b.props.columns.forEach((c) => rowsOf(c && c.blocks))
  })
  rowsOf(doc && doc.blocks)
  return found
}

/**
 * The values to fill an email with for its SAMPLE: { name: value } for every
 * {{value}} it uses (emailValues). One the sample holds is its value; one it
 * does not is left showing as {{name}}, so the person designing still sees
 * what is missing. A table of rows gets the sample's list, or none.
 * For the designer's preview and "Send a test" only — a real send fills with
 * the sender's values.
 */
export function sampleValues(doc, sample) {
  const out = {}
  const rows = new Set()
  const rowsOf = (blocks) => (blocks || []).forEach((b) => {
    if (b && b.type === 'rows' && b.props && typeof b.props.source === 'string') rows.add(b.props.source)
    if (b && b.type === 'columns' && b.props && Array.isArray(b.props.columns)) b.props.columns.forEach((c) => rowsOf(c && c.blocks))
  })
  rowsOf(doc && doc.blocks)
  emailValues(doc).forEach((name) => {
    const v = sample && typeof sample === 'object' ? getAtPath(sample, name) : undefined
    if (rows.has(name)) { if (Array.isArray(v)) out[name] = v; return }
    out[name] = v === undefined || v === null || typeof v === 'object' ? `{{${name}}}` : v
  })
  return out
}

const unescapeAttr = (v) => v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

/**
 * One recipient's copy of what emailHtml made: { subject, preheader, html, text }
 * with the {{values}} filled in.
 *
 * AFTER the HTML is made, never before: a value put into the document first
 * would be read as the text box's markup, so a customer named
 * "[click](https://…)" would become a link. Here a value is only ever text —
 * escaped in the HTML — and a value in a link must make a link: a filled
 * address that is not http(s), mailto: or tel: (a picture: not http(s)) is
 * refused (EMAIL_BAD_VALUE), as a mail that cannot be recalled should be.
 *
 * @param values  { name: value }; a missing one is left empty
 * @param link    optional (url, n) → the address to write instead: tracking
 *                swaps every link for its own, n counting links from 0
 * @param pixel   optional address of a 1×1 picture added at the end (opens)
 */
export function fillEmail(message, values = {}, { link, pixel } = {}) {
  const valueOf = (name) => {
    const v = Object.prototype.hasOwnProperty.call(values || {}, name) ? values[name] : undefined
    return v === undefined || v === null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v))
  }
  const plain = (s) => String(s == null ? '' : s).replace(VALUE_TOKEN, (m, name) => valueOf(name))
  const bad = (what, url) => {
    const e = new Error(`A value made ${what} that cannot go in an email: "${url.slice(0, 100)}"`)
    e.code = 'EMAIL_BAD_VALUE'
    return e
  }
  let n = 0
  let html = String(message.html || '').replace(/ (href|src)="([^"]*)"/g, (m, attr, raw) => {
    const given = unescapeAttr(raw)
    let url = plain(given)
    if (attr === 'href') {
      if (given !== url && !safeHref(url.trim())) throw bad('a link', url)
      url = url.trim()
      if (link) url = String(link(url, n++))
    } else if (given !== url) {
      url = url.trim()
      if (!/^https?:\/\//i.test(url)) throw bad('a picture address', url)
    }
    return ` ${attr}="${escapeHtml(url)}"`
  })
  html = html.replace(VALUE_TOKEN, (m, name) => escapeHtml(valueOf(name)))
  // Tables of rows LAST: their cells are the senders' data, never read as values.
  html = fillRows(html, values, ROWS_MARK, rowsTableHtml)
  if (pixel) {
    const img = `<img src="${escapeHtml(pixel)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;margin:0">`
    html = html.includes('</body>') ? html.replace('</body>', `${img}</body>`) : html + img
  }
  return { subject: plain(message.subject), preheader: plain(message.preheader), html, text: fillRows(plain(message.text), values, ROWS_TEXT_MARK, rowsTableText) }
}

function draftNote(message, fontStack) {
  return `<div style="${css({ border: '1px dashed #f59e0b', background: '#fffbeb', color: '#92400e', padding: '10px 12px', 'font-family': fontStack, 'font-size': '13px', 'line-height': 1.4, 'border-radius': '4px' })}">${escapeHtml(message)}</div>`
}

function draftStyle(doc) {
  const s = emailStyle(doc)
  const d = EMAIL_STYLE_DEFAULTS
  const ok = validateEmail({ ...doc, kind: EMAIL_KIND, version: EMAIL_VERSION, id: 'x', name: 'x', subject: 'x', blocks: [] }).errors.map((e) => e.path)
  const out = { ...s }
  Object.keys(d).forEach((k) => { if (ok.includes(`style.${k}`)) out[k] = d[k] })
  return out
}

// ── WHAT A MAIL CLIENT WILL NOT SHOW ─────────────────────────────────────
// Advisory, for HTML written by hand (a template pasted in): what Outlook,
// Gmail and the rest will draw differently from a browser preview. emailHtml's
// own output is held to these by its tests. Phrased as what the author will
// see happen, not as rule names.
const CLIENT_CHECKS = [
  { re: /display\s*:\s*(flex|grid)/i, say: 'Outlook (desktop) ignores flexbox and grid — this layout will stack vertically. Use a <table> for structure.' },
  { re: /position\s*:\s*(absolute|fixed|sticky)/i, say: 'Outlook ignores positioning — anything placed this way will land in the normal flow.' },
  { re: /<style\b/i, say: 'Some clients (Gmail on mobile in particular) drop <style> blocks. Inline the styles you cannot lose.' },
  { re: /background-image\s*:/i, say: 'Outlook needs VML for background images — this one will simply not appear.' },
  { re: /\d(rem|vh|vw)\b/i, say: 'rem/vh/vw are unreliable in email. Use px.' },
  { re: /<img\b(?![^>]*\balt\s*=)[^>]*>/i, say: 'An <img> with no alt — many clients block images by default, and this one will show nothing at all.' },
  { re: /<(video|audio|svg|canvas)\b/i, say: 'Video, audio, SVG and canvas do not render in most mail clients.' },
  { re: /<img\b(?![^>]*\bwidth\s*=)[^>]*>/i, say: 'An <img> with no width attribute — Outlook sizes it from the file, which is often not what you drew.' },
  { re: /<script\b|\son[a-z]+\s*=|javascript:/i, say: 'Scripts, event handlers and javascript: links are removed or blocked by every mail client.' }
]

/** → [{ message }]. Nothing here changes the HTML. */
export function emailWarnings(html) {
  const body = String(html == null ? '' : html)
  if (!body.trim()) return []
  const out = CLIENT_CHECKS.filter((c) => c.re.test(body)).map((c) => ({ message: c.say }))
  if (!/<table\b/i.test(body) && /<div\b[\s\S]*<div\b/i.test(body)) {
    out.push({ message: 'No <table> anywhere — nested <div>s are laid out by Word in Outlook and rarely survive. Tables are still the reliable way to build an email.' })
  }
  return out
}
