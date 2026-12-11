// THE TEXT DOCUMENT — a message as plain words with {{values}}, designed
// against a sample of what a sender posts. Not tied to where it goes: Slack
// posts it today, and any other sender (a text message, a chat app) can post
// the same design. Pure and immutable: no React, no storage, no sending.
//
//   {
//     kind: 'xeplr-text', version: 1,
//     id: 'shipment_update', name: 'Shipment update',
//     text: 'Order {{order_id}} is now {{current_status|upper}}.\nAmount: {{amount|money}}',
//     timeZone?: 'Asia/Kolkata',      ← for times sent with a zone
//     sample?: { … }                  ← what the sender posts, kept to design against
//   }
//
// Values and formats are a Slack message's (slack.js: `{{amount|money}}`,
// `{{at|datetime}}`), filled by the same code. Nothing is escaped here: plain
// words have no marks, and each sender escapes for where it posts (Slack's
// `<!channel>` cannot come from a value).

import { SLACK_FORMATS, fillValues, formatProblems, isTimeZone, samplePaths, slackValues, MAX_SAMPLE_BYTES } from './slack.js'

export const TEXT_KIND = 'xeplr-text'
export const TEXT_VERSION = 1

/** Long enough for any notice; under what chat apps and SMS gateways take. */
export const MAX_TEXT = 4000

const TEXT_ID = /^[A-Za-z0-9_-]+$/

/** The settings a text design has, for its designer's panel. */
export const TEXT_SETTINGS = [
  { path: 'name', label: 'Name', type: 'line' },
  { path: 'text', label: 'The message', type: 'words', help: 'Type {{ to put in a value from the sample; {{amount|money}} formats it.' },
  { path: 'timeZone', label: 'Time zone', type: 'line', help: 'For times the sender sends with a zone (…Z, …+05:30). Empty = Asia/Kolkata. A time sent with no zone is shown as written.' }
]

/** The formats a value may take: {{x|money}} — the same as a Slack message's. */
export const TEXT_FORMATS = SLACK_FORMATS

/** A new text design. */
export function createText({ id, name, text = '', sample } = {}) {
  return { kind: TEXT_KIND, version: TEXT_VERSION, id, name, text, ...(sample !== undefined ? { sample } : {}) }
}

/** name, text, timeZone, sample: empty timeZone/sample are taken away. */
export function setTextProperty(doc, key, value) {
  const next = { ...doc }
  if ((value === undefined || value === '' || value === null) && (key === 'sample' || key === 'timeZone')) { delete next[key]; return next }
  next[key] = value
  return next
}

/** → { ok, errors: [{ path, message }] } */
export function validateText(doc) {
  const errors = []
  const err = (path, message) => errors.push({ path, message })
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return { ok: false, errors: [{ path: '', message: 'A text design must be an object' }] }
  if (doc.kind !== TEXT_KIND) err('kind', `must be "${TEXT_KIND}"`)
  if (doc.version !== TEXT_VERSION) err('version', `must be ${TEXT_VERSION}`)
  if (typeof doc.id !== 'string' || !TEXT_ID.test(doc.id)) err('id', 'must contain only letters, digits, _ and -')
  if (typeof doc.name !== 'string' || !doc.name.trim()) err('name', 'must say which message this is, e.g. "Shipment update"')
  if (typeof doc.text !== 'string' || !doc.text.trim()) err('text', 'cannot be empty — it is the message')
  else if (doc.text.length > MAX_TEXT) err('text', `must be under ${MAX_TEXT} characters`)
  if (doc.timeZone !== undefined && !isTimeZone(doc.timeZone)) err('timeZone', 'must be a time zone like Asia/Kolkata')
  if (doc.sample !== undefined) {
    if (!doc.sample || typeof doc.sample !== 'object') err('sample', 'must be what the sender posts: an object or a list')
    else if (JSON.stringify(doc.sample).length > MAX_SAMPLE_BYTES) err('sample', `must be under ${MAX_SAMPLE_BYTES / 1024} KB`)
  }
  formatProblems(doc.text, 'text').forEach((e) => err(e.path, e.message))
  return { ok: errors.length === 0, errors }
}

/** The {{values}} a text design uses, in order: [{ path, format }]. */
export function textValues(doc) {
  return slackValues({ text: doc && doc.text, blocks: [] })
}

/** What a sample holds, offered as {{ is typed (slack.js's samplePaths, without lists). */
export function textSamplePaths(sample, opts) {
  return samplePaths(sample, opts).filter((p) => !p.list && !p.of)
}

/**
 * The words a sender posts, for what was posted: { text, problems }.
 * Refuses (throws TEXT_INVALID, with `.errors`) a design validateText
 * refuses; with `draft: true` — the designer's preview — it fills what it
 * can and names the problems instead.
 */
export function fillText(doc, payload, { draft = false } = {}) {
  const checked = validateText(doc)
  if (!checked.ok && !draft) {
    const e = new Error(`The text cannot be sent as it is: ${checked.errors.map((x) => `${x.path} ${x.message}`).join('; ')}`)
    e.code = 'TEXT_INVALID'
    e.errors = checked.errors
    throw e
  }
  const text = fillValues(doc && doc.text, payload, { timeZone: doc && doc.timeZone }).slice(0, MAX_TEXT)
  return { text, problems: draft ? checked.errors.map((x) => ({ id: null, message: `${x.path} ${x.message}`.trim() })) : [] }
}
