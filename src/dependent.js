// A DROPDOWN THAT DEPENDS ON ANOTHER — a defect sub type offered only for the
// failure type chosen above it.
//
//   { "type": "dropdown", "props": { "name": "defectSubTypeId",
//       "data": { "source": "table", "table": "defect_sub_types",
//                 "filterBy": { "field": "failureTypeId", "column": "failure_type_id" } } } }
//
// `field` is the input on THIS screen whose value decides; `column` is the
// column of the options' table that must hold that value. The options are
// read once, with that column (`?with=failure_type_id`), and narrowed here
// as the person changes the field above — no request per change.
//
// Narrowing is what the person sees, not the rule: @xeplr/factory refuses a
// saved pair that does not match, so a request made up by hand fails too.

/** A node's filterBy, when it has one — else null. */
export function filterOf(node) {
  const data = node && node.props && node.props.data
  const f = data && data.source === 'table' ? data.filterBy : null
  return f && typeof f === 'object' && typeof f.field === 'string' && typeof f.column === 'string' ? f : null
}

/**
 * The options a dependent dropdown offers for these values.
 *
 *   nothing chosen above → nothing to choose here
 *   rows that carry the column → those whose column holds the value above
 *   rows that do not (a server older than filterBy sent id and name only)
 *     → all of them: better a list too long than an empty one nobody can
 *     explain; the server still checks the pair if it can.
 */
export function narrowOptions(node, items, values) {
  const f = filterOf(node)
  const list = Array.isArray(items) ? items : []
  if (!f) return list
  const above = values ? values[f.field] : undefined
  if (above === undefined || above === null || above === '') return []
  if (!list.some((o) => o && Object.prototype.hasOwnProperty.call(o, f.column))) return list
  return list.filter((o) => o[f.column] !== undefined && o[f.column] !== null && String(o[f.column]) === String(above))
}

/** The nodes whose options depend on the field named `name` (filterBy). */
export function dependentsOf(nodes, name) {
  return (nodes || []).filter((n) => { const f = filterOf(n); return f && f.field === name })
}

/** The function-fed choices that ask their function again when `name` changes (dependsOn). */
export function fedDependentsOf(nodes, name) {
  return (nodes || []).filter((n) => dependsOnOf(n).includes(name))
}

/**
 * After `name` changed: every dropdown below it whose value is no longer
 * offered is emptied — and the ones below THAT, in turn. `null`, not
 * missing: a save sends it, so the record loses the stale choice too.
 *
 * A choice fed by a function that depends on `name` (dependsOn) is emptied
 * whenever `name` really changed — its options were the old value's — so
 * `previous` (the values before the change) is needed for those.
 *
 * @param itemsOf (node) → the node's loaded rows, or null while they load
 *                (a value is left alone until there is a list to judge it by)
 * @param previous the values before this change (optional)
 * @returns the values, a new object when anything was emptied
 */
export function clearStale(nodes, values, name, itemsOf, previous) {
  let out = values
  const queue = [name]
  const seen = new Set()
  const same = (a, b) => (a === undefined || a === null ? '' : String(a)) === (b === undefined || b === null ? '' : String(b))
  while (queue.length) {
    const changed = queue.shift()
    if (seen.has(changed)) continue
    seen.add(changed)
    // A field emptied here (queued) really changed; the first one, only if its value differs.
    if (previous && (changed !== name || !same(previous[name], values[name]))) {
      fedDependentsOf(nodes, changed).forEach((n) => {
        const own = n.props.name
        const v = out[own]
        if (v === undefined || v === null || v === '') return
        if (out === values) out = { ...values }
        out[own] = null
        queue.push(own)
      })
    }
    dependentsOf(nodes, changed).forEach((n) => {
      const own = n.props.name
      const v = out[own]
      if (v === undefined || v === null || v === '') return
      const items = itemsOf(n)
      if (!items) return
      if (narrowOptions(n, items, out).some((o) => String(o.id) === String(v))) return
      if (out === values) out = { ...values }
      out[own] = null
      queue.push(own)
    })
  }
  return out
}

// A CHOICE FED BY A FUNCTION THAT DEPENDS ON OTHER FIELDS — a database's
// tables, offered for the connection chosen above them.
//
//   { "type": "dropdown", "props": { "name": "tableName",
//       "data": { "source": "function", "function": "databaseTables",
//                 "dependsOn": ["connectionInfoId"] } } }
//
// The function is given those fields' values (ctx.values, and nothing else
// from the form) and asked again whenever one of them changes. While one is
// blank there is nothing to offer, and nothing is asked. A person changing
// one empties the choice: it was one of the old field's options.

/** A function-fed choice's dependsOn: the fields its function is given — else []. */
export function dependsOnOf(node) {
  const data = node && node.props && node.props.data
  const list = data && data.source === 'function' && Array.isArray(data.dependsOn) ? data.dependsOn : []
  return list.filter((n) => typeof n === 'string' && n)
}

/** The fields whose text may hold {{values}} a function offers (insertValues). */
export const VALUE_TEXT_TYPES = ['text', 'textarea']
const CHOICES = ['dropdown', 'radio', 'multiselect']

/**
 * WHICH FUNCTION FEEDS A FIELD (event fieldOptions): `{ function, dependsOn }`
 * — a choice's `data: { source: 'function', … }` (its options), or a text
 * field's `insertValues: { function, dependsOn? }` (the {{values}} its words
 * may hold, offered as the message designers offer them). null otherwise.
 * One answer for the controller, the checker and the server (@xeplr/factory).
 */
export function optionsSourceOf(node) {
  const p = (node && node.props) || {}
  let src = null
  if (CHOICES.includes(node && node.type) && p.data && p.data.source === 'function') src = p.data
  else if (VALUE_TEXT_TYPES.includes(node && node.type) && p.insertValues && typeof p.insertValues === 'object') src = p.insertValues
  if (!src || typeof src.function !== 'string' || !src.function) return null
  const dependsOn = Array.isArray(src.dependsOn) ? src.dependsOn.filter((n) => typeof n === 'string' && n) : []
  return { function: src.function, dependsOn }
}

/**
 * The values a function-fed choice's (or value text's) function is given:
 * { field: value } for each name in its dependsOn — null when one of them is
 * blank (nothing chosen above, nothing to ask for), undefined when it
 * depends on nothing.
 */
export function dependsValues(node, values) {
  const src = optionsSourceOf(node)
  const names = src ? src.dependsOn : dependsOnOf(node)
  if (!names.length) return undefined
  const out = {}
  for (const name of names) {
    const v = values ? values[name] : undefined
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return null
    out[name] = v
  }
  return out
}
