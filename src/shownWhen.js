// A FIELD SHOWN ONLY WHEN IT APPLIES — on any input:
//   when: [{ field, op, value }]   shown while the record matches (buttons.js
//                                  conditionMet — the rules a button's `when` uses);
//                                  e.g. a request's Status and decision only once
//                                  it is saved: [{ field: "id", op: "notEmpty" }].
//                                  Not shown: not checked either (validateValues).
//   hideIfOnlyOption: true         a dropdown with one choice or none is not
//                                  shown — its function offers a person only
//                                  themselves, so there is nothing to pick.
import { conditionMet } from './buttons.js'

/** Whether an input's `when` holds for these values (none: always). */
export function whenHolds(node, values) {
  const rules = node && node.props && node.props.when
  return !Array.isArray(rules) || !rules.length || conditionMet(rules, values || {})
}

/** Whether an input is shown: its `when` holds, and — hideIfOnlyOption — its loaded choices are more than one. */
export function fieldShown(node, values, options) {
  if (!whenHolds(node, values)) return false
  if (node && node.props && node.props.hideIfOnlyOption === true) {
    const o = options || null
    if (!o || o.loading) return false
    return Array.isArray(o.items) && o.items.length > 1
  }
  return true
}
