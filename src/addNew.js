// "＋ NEW…" IN A CHOICE — add the thing a required box needs, where you are.
//
// A dropdown over a table, or an autocomplete, can offer to make a new one in
// a popup: the person never has to leave a half-filled form to go and make
// the design, the connection, the department it needs. Once it is saved it is
// picked.
//
// `props.addNew` is either
//   "department_edit"                          a screen: opened for a new record
//   [{ label?, screen?, creator?, params?, value? }]   several ways to add one
// where `creator` names something the APP draws in the popup (a designer, a
// connection form) — handed to FactoryScreen as `creators: { name: … }`. A
// screen holds no code: a creator is a name, never the code itself.
//
// `params` are plain values, or `{values.<field>}`: that field's value on this
// form when "＋ New" is chosen (addParamsOf).
//
// A dropdown over a table picks the new record's id. One whose options come
// from a server function (`data.source: 'function'`) may name its options
// differently — `value: "saved:{id}"` says which option the new record is,
// from the saved record's fields (`{id}`, `{name}`…).
//
// No React here.

const NAME = /^[A-Za-z0-9_-]{1,120}$/
const ENTRY_KEYS = ['label', 'screen', 'creator', 'params', 'value']
const VALUE_HOLE = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g

/**
 * The ways a box offers to add one → [{ key, label, screen?, creator?, params }].
 * `screenName(id)` gives a screen's name for the default label.
 */
export function addNewItems(props, screenName) {
  const raw = props && props.addNew
  if (raw === undefined || raw === null || raw === '') return []
  const list = typeof raw === 'string' ? [{ screen: raw }] : Array.isArray(raw) ? raw : []
  return list.filter((e) => e && (e.screen || e.creator)).map((e, i) => {
    const named = e.screen && screenName ? screenName(e.screen) : null
    return {
      key: 'add:' + i,
      label: e.label || ('＋ New' + (named ? ' ' + String(named).toLowerCase() : '')),
      screen: e.screen || null,
      creator: e.creator || null,
      params: e.params && typeof e.params === 'object' ? e.params : null,
      value: typeof e.value === 'string' ? e.value : null
    }
  })
}

const VALUES_BINDING = /^\{values\.([A-Za-z_][\w]*)\}$/

/**
 * The params a "＋ New" hands its popup, with `{values.<field>}` replaced by
 * that field's value on this form now (a line's notification → the new
 * action belongs to it). Anything else is passed as written.
 */
export function addParamsOf(params, values) {
  if (!params || typeof params !== 'object') return params || null
  const out = {}
  Object.keys(params).forEach((k) => {
    const v = params[k]
    const m = typeof v === 'string' ? VALUES_BINDING.exec(v.trim()) : null
    out[k] = m ? (values && values[m[1]] !== undefined ? values[m[1]] : null) : v
  })
  return out
}

/** What is wrong with `props.addNew` → err(path, message) for each problem. */
export function checkAddNew(value, at, err) {
  if (value === undefined) return
  if (typeof value === 'string') {
    if (!NAME.test(value)) err(at, 'must be the key of the screen that adds one, e.g. "department_edit" — or a list of ways to add one')
    return
  }
  if (!Array.isArray(value) || !value.length) { err(at, 'must be a screen\'s key, or a list of { label, screen } / { label, creator }'); return }
  value.forEach((e, i) => {
    const p = `${at}[${i}]`
    if (!e || typeof e !== 'object' || Array.isArray(e)) { err(p, 'must be { label, screen } or { label, creator }'); return }
    const extra = Object.keys(e).filter((k) => !ENTRY_KEYS.includes(k))
    if (extra.length) err(p, `has keys "＋ New" does not use — remove: ${extra.join(', ')}`)
    if (e.label !== undefined && !(typeof e.label === 'string' && e.label.trim())) err(`${p}.label`, 'must be the words shown, e.g. "＋ New webhook"')
    if (Boolean(e.screen) === Boolean(e.creator)) err(p, 'needs one of "screen" (a form opened for a new record) or "creator" (something the app draws in the popup)')
    if (e.screen !== undefined && !(typeof e.screen === 'string' && NAME.test(e.screen))) err(`${p}.screen`, 'must be the key of a screen, e.g. "department_edit"')
    if (e.creator !== undefined && !(typeof e.creator === 'string' && NAME.test(e.creator))) err(`${p}.creator`, 'must be the name the app gives it in `creators`, e.g. "slackWebhook"')
    if (e.value !== undefined) {
      if (!(typeof e.value === 'string' && e.value.length <= 200 && /\{[A-Za-z_][A-Za-z0-9_]*\}/.test(e.value))) err(`${p}.value`, 'must be the option the new record is, with its fields in braces, e.g. "saved:{id}"')
      else if (!e.screen) err(`${p}.value`, 'is for a screen — a creator hands back the value itself')
    }
    if (e.params !== undefined) {
      if (!e.params || typeof e.params !== 'object' || Array.isArray(e.params)) err(`${p}.params`, 'must be { name: value }')
      else Object.keys(e.params).forEach((k) => {
        const v = e.params[k]
        if (!(v === null || ['string', 'number', 'boolean'].includes(typeof v))) err(`${p}.params.${k}`, 'must be a plain value — text, a number, true or false')
      })
    }
  })
}

/**
 * What a new one made by a creator is in the box: a dropdown's id, or an
 * autocomplete's suggestion. `made` is what the creator handed back —
 * { id, name } for a dropdown; { value, label? } (or a plain string) for an
 * autocomplete.
 */
export function madeValue(node, made, item) {
  if (made === undefined || made === null) return null
  if (node.type === 'dropdown' && item && item.value && typeof made === 'object') {
    let missing = false
    const id = item.value.replace(VALUE_HOLE, (all, k) => {
      const v = made[k]
      if (v === undefined || v === null || v === '') { missing = true; return '' }
      return String(v)
    })
    return missing ? null : { ...made, id }
  }
  if (node.type === 'autocomplete') {
    if (typeof made === 'string' || typeof made === 'number') return { value: String(made) }
    const value = made.value !== undefined ? made.value : made.label !== undefined ? made.label : made.name
    return value === undefined || value === null ? null : { ...made, value: String(value) }
  }
  if (typeof made === 'string' || typeof made === 'number') return { id: made }
  return made.id === undefined || made.id === null ? null : made
}

/** The suggestion that is the one just made: same value, or same label. */
export function suggestionFor(made, suggestions) {
  const want = String(made.value).toLowerCase()
  const label = made.label ? String(made.label).toLowerCase() : null
  return (suggestions || []).find((s) => String(s.value).toLowerCase() === want)
    || (label && (suggestions || []).find((s) => String(s.label || '').toLowerCase() === label))
    || (suggestions || []).find((s) => String(s.label || '').toLowerCase() === want)
    || null
}

/** Value a dropdown's <select> uses for its "＋ New" rows — never a real id. */
export const ADD_NEW_VALUE = '\u0000xeplr-add:'
