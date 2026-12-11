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

/** The nodes whose options depend on the field named `name`. */
export function dependentsOf(nodes, name) {
  return (nodes || []).filter((n) => { const f = filterOf(n); return f && f.field === name })
}

/**
 * After `name` changed: every dropdown below it whose value is no longer
 * offered is emptied — and the ones below THAT, in turn. `null`, not
 * missing: a save sends it, so the record loses the stale choice too.
 *
 * @param itemsOf (node) → the node's loaded rows, or null while they load
 *                (a value is left alone until there is a list to judge it by)
 * @returns the values, a new object when anything was emptied
 */
export function clearStale(nodes, values, name, itemsOf) {
  let out = values
  const queue = [name]
  const seen = new Set()
  while (queue.length) {
    const changed = queue.shift()
    if (seen.has(changed)) continue
    seen.add(changed)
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
