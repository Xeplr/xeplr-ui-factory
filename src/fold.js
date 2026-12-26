// FOLDING — a label (a heading) that folds the controls under it: its
// `folds` names them (node ids), `folded: true` starts it closed. A press on
// the heading opens or closes them; what each person left is kept in the
// browser (or the phone) by screen and heading. Pure: the controller keeps
// the state (useFactoryScreen `folds`), the views draw the heading.

/** The ids a label folds, or null when it folds nothing. */
export function foldsOf(node) {
  const f = node && node.type === 'label' && node.props && node.props.folds
  return Array.isArray(f) && f.length ? f.map(String) : null
}

/** Whether a folding heading is open: what was left (`kept`, true/false), else open unless `folded`. */
export function foldOpen(node, kept) {
  if (kept === true || kept === false) return kept
  return !(node && node.props && node.props.folded === true)
}

/** The ids hidden by the closed headings of `nodes` — `isOpen(node)` says which are open. */
export function foldedIds(nodes, isOpen) {
  const out = new Set()
  ;(nodes || []).forEach((n) => {
    const ids = foldsOf(n)
    if (ids && !isOpen(n)) ids.forEach((id) => out.add(id))
  })
  return out
}

/** Where a heading's open or closed is kept: by screen and heading. */
export function foldKey(screenId, nodeId) {
  return 'xeplr-fold:' + screenId + ':' + nodeId
}

/** What a document's folding headings may say — problems as { path, message }. */
export function foldProblems(doc) {
  const out = []
  const ids = new Set((doc.nodes || []).map((n) => n.id))
  ;(doc.nodes || []).forEach((n, i) => {
    const p = n.props || {}
    const at = `nodes[${i}].props`
    if (p.folds !== undefined) {
      if (n.type !== 'label') out.push({ path: `${at}.folds`, message: 'only a label folds the controls under it' })
      else if (!Array.isArray(p.folds) || !p.folds.length) out.push({ path: `${at}.folds`, message: 'must be the ids of the controls it folds — e.g. ["policy-paid", "policy-sick"]' })
      else p.folds.forEach((id, j) => {
        if (id === n.id) out.push({ path: `${at}.folds[${j}]`, message: 'a heading cannot fold itself' })
        else if (!ids.has(id)) out.push({ path: `${at}.folds[${j}]`, message: `no control "${id}" on this screen` })
      })
    }
    if (p.folded !== undefined && typeof p.folded !== 'boolean') out.push({ path: `${at}.folded`, message: 'must be true or false — true starts it closed' })
    if (p.folded === true && p.folds === undefined) out.push({ path: `${at}.folded`, message: 'folded needs folds — the controls it closes' })
  })
  return out
}

/** A list's button for a new record: its `newLabel`, else "+ New". */
export function newLabelOf(props) {
  const l = props && typeof props.newLabel === 'string' ? props.newLabel.trim() : ''
  return l || '+ New'
}

/** What a list's newLabel may be — a problem's message, or null. */
export function newLabelProblem(props) {
  if (!props || props.newLabel === undefined) return null
  if (typeof props.newLabel !== 'string' || !props.newLabel.trim()) return 'must be the words on the button — e.g. "Apply for leave"'
  if (props.newLabel.length > 40) return 'keep it under 40 characters'
  return null
}
