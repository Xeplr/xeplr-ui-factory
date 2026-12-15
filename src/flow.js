// A FLOW — screens, one after another, and what decides which comes next.
//
// A screen is a form; a flow is the journey across several of them. Each step
// shows one screen, and the arrows leaving it say where to go once it is
// filled in: the first arrow whose test passes, and failing all of them, the
// one with no test — "otherwise". A step with no arrows ends the journey.
//
// Pure data, like controls.js: no React, no requests. The designer edits this
// shape, the server is handed the same shape, and both sides check it with
// validateFlow().
//
//   { kind: 'xeplr-flow', version: 1, key: 'employee_registration',
//     name: 'Employee registration',
//     steps: [
//       { stepKey: 'details', screen: 'employee_edit', label: 'Details',
//         layout: { x: 40, y: 40 },
//         transitions: [
//           { when: { field: 'type', op: '=', value: 'contractor' }, target: 'contract' },
//           { when: null, target: 'payroll' }
//         ] },
//       …
//     ] }
//
// LET A FUNCTION DECIDE: an arrow may name one of the app's registered
// functions (@xeplr/actions, event 'decide') instead of a step. The engine
// asks it where to go; `targets` are the steps it may choose (none: any):
//
//   { when: null, decide: 'routeByAmount', targets: ['review', 'thanks'] }
//
// WHO RUNS IT: the workflow engine, not the browser. A run remembers where it
// got to, so a journey can be left and picked up later — by someone else, on
// another day. The browser only shows the screen it is told to and sends back
// what was typed.

export const FLOW_KIND = 'xeplr-flow'
export const FLOW_VERSION = 1

/** Where a journey can end, instead of another step — the engine's own word for a journey that finished. */
export const FLOW_END = 'end_success'

/**
 * The tests an arrow can carry, spelled the way the workflow engine accepts
 * them. One comparison per arrow; more than one is more steps.
 */
export const FLOW_OPERATORS = [
  { op: '=', label: 'is' },
  { op: '!=', label: 'is not' },
  { op: '>', label: 'is more than' },
  { op: '>=', label: 'is at least' },
  { op: '<', label: 'is less than' },
  { op: '<=', label: 'is at most' },
  { op: 'contains', label: 'contains' },
  { op: 'notContains', label: 'does not contain' },
  { op: 'startsWith', label: 'starts with' },
  { op: 'endsWith', label: 'ends with' },
  { op: 'isEmpty', label: 'is empty' },
  { op: 'isNotEmpty', label: 'is not empty' }
]

/** The comparisons that need no value typed beside them. */
export const VALUELESS_OPERATORS = ['isEmpty', 'isNotEmpty']

/**
 * Other spellings the workflow engine accepts on the way in ('eq' for '=').
 * It always answers in the spellings above, but a flow written by hand in the
 * engine's own words must still read — and save — here.
 */
export const FLOW_OPERATOR_ALIASES = {
  eq: '=', equals: '=', '==': '=',
  neq: '!=', notEquals: '!=', '<>': '!=',
  gt: '>', gte: '>=', lt: '<', lte: '<=',
  isNull: 'isEmpty', isNotNull: 'isNotEmpty',
  doesNotContain: 'notContains'
}

/** An operator in this designer's spelling, whichever the engine's it came in. */
export function canonicalOperator(op) {
  if (FLOW_OPERATORS.some((o) => o.op === op)) return op
  return FLOW_OPERATOR_ALIASES[op] || null
}

const KEY = /^[A-Za-z][A-Za-z0-9_]*$/
// A registered function's name — the same rule as events.js.
const FUNCTION = /^[A-Za-z_][\w.-]{0,99}$/

/**
 * Where an arrow can lead: its target, or — when a function decides — the
 * steps it may choose, and every step when it lists none.
 */
export function arrowTargets(flow, t) {
  if (!t) return []
  if (t.decide) return Array.isArray(t.targets) && t.targets.length ? t.targets : flow.steps.map((s) => s.stepKey)
  return t.target ? [t.target] : []
}
const MAX_KEY = 63

// ── a step's own buttons (workflow-engine 5.4) ──────────────────────────
//
// Approve / Send back instead of Next. The one pressed is the step's
// `output.action`, which its arrows test like a field:
//
//   buttons: [{ key: 'approve', label: 'Approve', tone: 'primary' },
//             { key: 'send_back', label: 'Send back', note: 'required' }]
//   transitions: [{ when: { field: 'action', op: '=', value: 'send_back' }, target: 'd4' },
//                 { when: null, target: 'd6' }]
//
// No buttons is the usual Next.

/** What a button's arrows test — the engine puts the key pressed there. */
export const BUTTON_FIELD = 'action'
/** How a button may look in the runner: the main one, a plain one, a red one. */
export const FLOW_BUTTON_TONES = ['primary', 'neutral', 'danger']
/** Whether pressing it asks for a note first: absent is no note box. */
export const FLOW_BUTTON_NOTES = ['optional', 'required']
/** The engine's rule for a button key. */
export const BUTTON_KEY = /^[a-z][a-z0-9_]*$/

/** A step's buttons, always a list. */
export function buttonsOf(step) {
  return (step && Array.isArray(step.buttons)) ? step.buttons : []
}

/** "Send back" → "send_back", made unique among `taken`. */
export function buttonKey(label, taken = []) {
  let stem = String(label || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .slice(0, MAX_KEY)
  if (!stem) stem = 'button'
  else if (!/^[a-z]/.test(stem)) stem = 'button_' + stem
  const used = new Set(taken)
  if (!used.has(stem)) return stem
  let n = 2
  while (used.has(`${stem}_${n}`)) n++
  return `${stem}_${n}`
}

/** What is wrong with a key typed for one of a step's buttons, or null. */
export function buttonKeyProblem(step, key, own) {
  const k = String(key || '')
  if (!k) return 'needs a key — what its arrows test'
  if (!BUTTON_KEY.test(k)) return 'a key is lowercase letters, digits and _, starting with a letter'
  if (k.length > MAX_KEY) return `a key is at most ${MAX_KEY} characters`
  if (buttonsOf(step).some((b) => b.key === k && b.key !== own)) return `"${k}" is already another button's key`
  return null
}

/** Does this test read the button pressed — "action is send_back"? */
export function isButtonTest(when) {
  return Boolean(when && typeof when === 'object' && when.field === BUTTON_FIELD &&
    canonicalOperator(when.op) === '=' && typeof when.value === 'string')
}

/** Adds a button to a step, its key made from its label unless given. Returns { flow, button }. */
export function addButton(flow, stepKey, { label, key, tone, note } = {}) {
  let button = null
  const next = mapStep(flow, stepKey, (s) => {
    const list = buttonsOf(s)
    button = { key: key || buttonKey(label, list.map((b) => b.key)), label: String(label || '').trim() || 'Button' }
    if (tone) button.tone = tone
    if (note) button.note = note
    return { ...s, buttons: [...list, button] }
  })
  return { flow: next, button }
}

/**
 * Changes a button's label, tone or note (`tone`/`note` '' or null removes
 * it). A new `key` renames it, and every arrow that tested the old key tests
 * the new one — the button's way on goes with it.
 */
export function setButton(flow, stepKey, key, patch = {}) {
  return mapStep(flow, stepKey, (s) => {
    const renamed = patch.key !== undefined && patch.key !== key ? patch.key : null
    const buttons = buttonsOf(s).map((b) => {
      if (b.key !== key) return b
      const out = { ...b, ...patch }
      ;['tone', 'note'].forEach((k) => { if (out[k] === '' || out[k] === null || out[k] === undefined) delete out[k] })
      return out
    })
    const transitions = renamed === null ? s.transitions : (s.transitions || []).map((t) => (
      isButtonTest(t.when) && t.when.value === key ? { ...t, when: { ...t.when, value: renamed } } : t
    ))
    return { ...s, buttons, transitions }
  })
}

/** Moves a button up (-1) or down (+1). Its arrows test its key, so they stay as they are. */
export function moveButton(flow, stepKey, key, by) {
  return mapStep(flow, stepKey, (s) => {
    const list = [...buttonsOf(s)]
    const i = list.findIndex((b) => b.key === key)
    const j = i + by
    if (i < 0 || j < 0 || j >= list.length) return s
    ;[list[i], list[j]] = [list[j], list[i]]
    return { ...s, buttons: list }
  })
}

/**
 * Removes a button, and the arrow that tested it. The "otherwise" stays, so
 * the step still goes somewhere; with no buttons left it is the usual Next.
 */
export function removeButton(flow, stepKey, key) {
  return mapStep(flow, stepKey, (s) => {
    const buttons = buttonsOf(s).filter((b) => b.key !== key)
    const transitions = (s.transitions || []).filter((t) => !(isButtonTest(t.when) && t.when.value === key))
    const out = { ...s, transitions }
    if (buttons.length) out.buttons = buttons
    else delete out.buttons
    return out
  })
}

/** An empty flow, ready to have screens dropped on it. */
export function createFlow({ key, name } = {}) {
  const flowName = name || 'New flow'
  return {
    kind: FLOW_KIND,
    version: FLOW_VERSION,
    key: key || flowKey(flowName),
    name: flowName,
    steps: []
  }
}

/** "Employee registration" → "employee_registration". */
export function flowKey(name) {
  const out = String(name || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .slice(0, MAX_KEY)
  return KEY.test(out) ? out : 'flow_' + out.replace(/^[^A-Za-z]+/, '')
}

/** Adds a step showing `screen`, at `at` (canvas pixels). Returns { flow, step }. */
export function addStep(flow, screen, { at, label, stepKey } = {}) {
  const base = stepKey || uniqueStepKey(flow, flowKey(screen))
  const step = {
    stepKey: base,
    screen,
    label: label || screen,
    layout: { x: Math.round((at && at.x) || 40), y: Math.round((at && at.y) || 40) },
    transitions: []
  }
  const steps = [...flow.steps, step]
  // The step before it, if it ended the journey, now leads here: dropping a
  // second screen on an empty canvas means "and then this one".
  const previous = flow.steps[flow.steps.length - 1]
  if (previous && !previous.transitions.length) {
    return { flow: { ...flow, steps: steps.map((s) => (s.stepKey === previous.stepKey ? { ...s, transitions: [{ when: null, target: step.stepKey }] } : s)) }, step }
  }
  return { flow: { ...flow, steps }, step }
}

/** A step key nothing else in the flow is using. */
export function uniqueStepKey(flow, base) {
  const taken = new Set(flow.steps.map((s) => s.stepKey))
  const stem = KEY.test(base) ? base : 'step'
  if (!taken.has(stem)) return stem
  let n = 2
  while (taken.has(`${stem}_${n}`)) n++
  return `${stem}_${n}`
}

/** Moves a step on the canvas. */
export function moveStep(flow, stepKey, at) {
  return mapStep(flow, stepKey, (s) => ({ ...s, layout: { x: Math.round(at.x), y: Math.round(at.y) } }))
}

/** Changes one thing about a step — its screen, its label. */
export function setStep(flow, stepKey, patch) {
  return mapStep(flow, stepKey, (s) => ({ ...s, ...patch }))
}

/** Removes a step, and every arrow pointing at it. */
export function removeStep(flow, stepKey) {
  return {
    ...flow,
    steps: flow.steps
      .filter((s) => s.stepKey !== stepKey)
      .map((s) => ({
        ...s,
        transitions: s.transitions
          .filter((t) => t.decide || t.target !== stepKey)
          .map((t) => (t.decide && Array.isArray(t.targets) ? { ...t, targets: t.targets.filter((k) => k !== stepKey) } : t))
      }))
  }
}

/**
 * Draws an arrow from one step to another (or to the end). A step's LAST
 * arrow is the one with no test — "otherwise" — so a new arrow goes in front
 * of it and the flow always has somewhere to go.
 */
export function addTransition(flow, fromKey, target, when = null) {
  return mapStep(flow, fromKey, (s) => {
    const rest = s.transitions.filter((t) => t.when !== null)
    const otherwise = s.transitions.find((t) => t.when === null)
    const next = when === null
      ? [...rest, { when: null, target }]
      : [...rest, { when, target }, ...(otherwise ? [otherwise] : [])]
    return { ...s, transitions: next }
  })
}

/** Changes one arrow of a step, by its position. */
export function setTransition(flow, fromKey, index, patch) {
  return mapStep(flow, fromKey, (s) => ({
    ...s,
    transitions: s.transitions.map((t, i) => (i === index ? { ...t, ...patch } : t))
  }))
}

/** Removes one arrow of a step, by its position. */
export function removeTransition(flow, fromKey, index) {
  return mapStep(flow, fromKey, (s) => ({ ...s, transitions: s.transitions.filter((_, i) => i !== index) }))
}

/** The step a journey starts at: the first one that nothing else points to, else the first. */
export function firstStep(flow) {
  if (!flow.steps.length) return null
  // A function that may go anywhere points at nothing in particular — it does
  // not make every step look like the middle of the journey.
  const pointedAt = new Set(flow.steps.flatMap((s) => s.transitions.flatMap((t) => (t.decide && !(t.targets && t.targets.length) ? [] : arrowTargets(flow, t)))))
  return flow.steps.find((s) => !pointedAt.has(s.stepKey)) || flow.steps[0]
}

/** Every step that can be reached from the first one. */
export function reachableSteps(flow) {
  const start = firstStep(flow)
  if (!start) return new Set()
  const byKey = new Map(flow.steps.map((s) => [s.stepKey, s]))
  const seen = new Set()
  const walk = (key) => {
    if (!key || key === FLOW_END || seen.has(key)) return
    const step = byKey.get(key)
    if (!step) return
    seen.add(key)
    step.transitions.forEach((t) => arrowTargets(flow, t).forEach(walk))
  }
  walk(start.stepKey)
  return seen
}

/**
 * Lays the steps out as the journey reads: the first on the left, each step
 * one column right of the step that leads to it, and the branches of one step
 * stacked in the same column — so an arrow runs forward and never crosses a
 * card to reach the one it means.
 * @param size  { w, h, gapX, gapY, left, top } in pixels
 */
export function layoutFlow(flow, size = {}) {
  const { w = 200, h = 86, gapX = 110, gapY = 50, left = 60, top = 60 } = size
  const start = firstStep(flow)
  if (!start) return flow
  const byKey = new Map(flow.steps.map((s) => [s.stepKey, s]))
  const depth = new Map([[start.stepKey, 0]])
  const queue = [start.stepKey]
  while (queue.length) {
    const key = queue.shift()
    ;(byKey.get(key).transitions || []).forEach((t) => {
      arrowTargets(flow, t).forEach((target) => {
        if (!byKey.has(target) || depth.has(target)) return
        depth.set(target, depth.get(key) + 1)
        queue.push(target)
      })
    })
  }
  // Steps nothing reaches go in a column of their own at the end, where they
  // are easy to see and to connect.
  const deepest = Math.max(0, ...depth.values())
  flow.steps.forEach((s) => { if (!depth.has(s.stepKey)) depth.set(s.stepKey, deepest + 1) })
  const rows = new Map()
  return {
    ...flow,
    steps: flow.steps.map((s) => {
      const d = depth.get(s.stepKey)
      const row = rows.get(d) || 0
      rows.set(d, row + 1)
      return { ...s, layout: { x: left + d * (w + gapX), y: top + row * (h + gapY) } }
    })
  }
}

/**
 * What is wrong with this flow, in the words of the person drawing it.
 * @param options.screens  the screen keys that exist, so a step cannot point at one that does not
 * @returns {{ ok, errors: [{ path, message }] }}
 */
export function validateFlow(flow, options = {}) {
  const errors = []
  const err = (path, message) => errors.push({ path, message })

  if (!flow || typeof flow !== 'object' || Array.isArray(flow)) {
    err('', 'A flow must be an object')
    return { ok: false, errors }
  }
  if (flow.kind !== FLOW_KIND) err('kind', `must be "${FLOW_KIND}"`)
  if (flow.version !== FLOW_VERSION) err('version', `must be ${FLOW_VERSION}`)
  if (!KEY.test(String(flow.key || ''))) err('key', 'must start with a letter and contain only letters, digits and _')
  else if (String(flow.key).length > MAX_KEY) err('key', `is longer than ${MAX_KEY} characters`)
  if (!String(flow.name || '').trim()) err('name', 'is required — what this journey is called')
  if (!Array.isArray(flow.steps)) {
    err('steps', 'must be an array of steps')
    return { ok: false, errors }
  }
  if (!flow.steps.length) err('steps', 'a flow needs at least one screen')

  const keys = new Map()
  const screens = options.screens ? new Set(options.screens) : null

  flow.steps.forEach((step, i) => {
    const at = `steps[${i}]`
    if (!step || typeof step !== 'object') { err(at, 'must be an object'); return }
    if (!KEY.test(String(step.stepKey || ''))) err(`${at}.stepKey`, 'must start with a letter and contain only letters, digits and _')
    else if (keys.has(step.stepKey)) err(`${at}.stepKey`, `"${step.stepKey}" is already used by steps[${keys.get(step.stepKey)}]`)
    else keys.set(step.stepKey, i)
    if (!String(step.screen || '').trim()) err(`${at}.screen`, 'must name the screen this step shows')
    else if (screens && !screens.has(step.screen)) err(`${at}.screen`, `"${step.screen}" is not a published screen`)
    if (step.layout && (!Number.isFinite(step.layout.x) || !Number.isFinite(step.layout.y))) {
      err(`${at}.layout`, 'must be { x, y } in pixels')
    }
    checkButtons(step, at, err)
    if (!Array.isArray(step.transitions)) { err(`${at}.transitions`, 'must be an array'); return }
    let otherwiseAt = -1
    step.transitions.forEach((t, j) => {
      const tp = `${at}.transitions[${j}]`
      if (!t || typeof t !== 'object') { err(tp, 'must be { when, target }'); return }
      if (t.decide !== undefined && t.decide !== null && t.decide !== '') {
        if (!FUNCTION.test(String(t.decide))) err(`${tp}.decide`, 'must be the name of a registered function, e.g. "routeByAmount"')
        if (t.targets !== undefined && !(Array.isArray(t.targets) && t.targets.every((k) => typeof k === 'string' && k))) err(`${tp}.targets`, 'must be a list of the steps the function may choose')
      } else if (!String(t.target || '').trim()) err(`${tp}.target`, `must name the step this arrow goes to, or "${FLOW_END}" — or a function to decide`)
      if (t.when === null || t.when === undefined) {
        if (otherwiseAt !== -1) err(tp, 'a step can have only one "otherwise" — the others need a test')
        otherwiseAt = j
      } else {
        checkWhen(t.when, tp, err)
        if (otherwiseAt !== -1) err(tp, '"otherwise" must be the last arrow, or the ones after it are never tried')
      }
    })
    // Arrows by the button pressed: each tests a button the step has, and a
    // button with no arrow of its own and no "otherwise" would go nowhere.
    const buttons = buttonsOf(step)
    if (buttons.length && step.transitions.some((t) => t && isButtonTest(t.when))) {
      const keysHere = new Set(buttons.map((b) => b && b.key))
      step.transitions.forEach((t, j) => {
        if (t && isButtonTest(t.when) && !keysHere.has(t.when.value)) err(`${at}.transitions[${j}].when.value`, `tests the button "${t.when.value}", which this step does not have`)
      })
      if (otherwiseAt === -1) {
        buttons.forEach((b, j) => {
          if (b && b.key && !step.transitions.some((t) => t && isButtonTest(t.when) && t.when.value === b.key)) {
            err(`${at}.buttons[${j}]`, `“${b.label || b.key}” goes nowhere — choose where it leads`)
          }
        })
      }
    }
  })

  // Targets are checked once every step key is known.
  flow.steps.forEach((step, i) => {
    ;(step.transitions || []).forEach((t, j) => {
      if (t && t.decide) {
        ;(t.targets || []).forEach((k) => {
          if (k !== FLOW_END && !keys.has(k)) err(`steps[${i}].transitions[${j}].targets`, `"${t.decide}" may choose "${k}", which is not a step of this flow`)
        })
        return
      }
      const target = t && t.target
      if (!target || target === FLOW_END) return
      if (!keys.has(target)) err(`steps[${i}].transitions[${j}].target`, `"${target}" is not a step of this flow`)
    })
  })

  const reachable = reachableSteps(flow)
  flow.steps.forEach((step, i) => {
    if (step && step.stepKey && !reachable.has(step.stepKey)) {
      err(`steps[${i}]`, `nothing leads to "${step.label || step.stepKey}" — draw an arrow to it, or remove it`)
    }
  })

  return { ok: errors.length === 0, errors }
}

function checkButtons(step, at, err) {
  if (step.buttons === undefined || step.buttons === null) return
  if (!Array.isArray(step.buttons)) { err(`${at}.buttons`, 'must be a list of { key, label, tone, note }'); return }
  const seen = new Set()
  step.buttons.forEach((b, j) => {
    const bp = `${at}.buttons[${j}]`
    if (!b || typeof b !== 'object') { err(bp, 'must be { key, label }'); return }
    const name = b.label || b.key || `button ${j + 1}`
    if (!BUTTON_KEY.test(String(b.key || ''))) err(`${bp}.key`, `“${name}”: a key is lowercase letters, digits and _, starting with a letter`)
    else if (seen.has(b.key)) err(`${bp}.key`, `two buttons share the key "${b.key}"`)
    seen.add(b.key)
    if (!String(b.label || '').trim()) err(`${bp}.label`, `the button "${b.key}" needs a label — what it reads`)
    if (b.note !== undefined && b.note !== null && b.note !== '' && !FLOW_BUTTON_NOTES.includes(b.note)) err(`${bp}.note`, `“${name}”: a note is "optional" or "required"`)
  })
}

function checkWhen(when, at, err) {
  if (typeof when !== 'object' || Array.isArray(when)) { err(at + '.when', 'must be { field, op, value }'); return }
  if (!String(when.field || '').trim()) err(`${at}.when.field`, 'must name a field of the screen this step shows')
  const op = canonicalOperator(when.op)
  const known = Boolean(op)
  if (!known) err(`${at}.when.op`, `must be one of: ${FLOW_OPERATORS.map((o) => o.op).join(', ')}`)
  if (known && !VALUELESS_OPERATORS.includes(op) && (when.value === undefined || when.value === null || when.value === '')) {
    err(`${at}.when.value`, 'needs a value to compare with')
  }
}

// ── navigation: where a step goes once its screen is saved ──────────────
//
// What the designer's Navigation panel says, in three plain choices — the
// common case of a step's arrows. A step whose arrows test its fields
// ("branches") is drawn with those; the panel says so rather than flattening
// them.

/**
 * How a step moves on:
 *   { mode: 'screen', target }            — always to this step
 *   { mode: 'decide', decide, targets }   — a registered function chooses
 *   { mode: 'end' }                       — the journey finishes here
 *   { mode: 'buttons', routes }           — by the button pressed: { [button key]: step key or FLOW_END }
 *   { mode: 'branches' }                  — arrows that test the screen's fields
 *   { mode: 'none' }                      — nothing chosen yet
 */
export function navigationOf(step) {
  const ts = (step && step.transitions) || []
  if (!ts.length) return { mode: 'none' }
  if (ts.some((t) => t.when)) {
    const routes = buttonRoutes(step)
    return routes ? { mode: 'buttons', routes } : { mode: 'branches' }
  }
  const t = ts[0]
  if (t.decide) return { mode: 'decide', decide: t.decide, targets: t.targets || [] }
  if (t.target === FLOW_END) return { mode: 'end' }
  return { mode: 'screen', target: t.target }
}

/**
 * Where each button leads, when every arrow of the step tests a button it has
 * (and the last may be "otherwise", for the buttons with no arrow of their
 * own). Anything else — a field tested, a button it does not have — is null:
 * those arrows are shown as they are, never flattened.
 */
function buttonRoutes(step) {
  const buttons = buttonsOf(step)
  const ts = step.transitions || []
  if (!buttons.length) return null
  const keys = new Set(buttons.map((b) => b.key))
  const tested = ts.filter((t) => t.when)
  const otherwise = ts.filter((t) => !t.when)
  if (!tested.every((t) => isButtonTest(t.when) && keys.has(t.when.value) && !t.decide)) return null
  if (otherwise.length > 1 || (otherwise.length && (otherwise[0].decide || ts[ts.length - 1] !== otherwise[0]))) return null
  // Two arrows for one button: only the first is ever taken — shown as they are.
  if (new Set(tested.map((t) => t.when.value)).size !== tested.length) return null
  const fallback = otherwise.length ? otherwise[0].target || '' : ''
  const routes = {}
  buttons.forEach((b) => {
    const hit = tested.find((t) => t.when.value === b.key)
    routes[b.key] = hit ? hit.target || '' : fallback
  })
  return routes
}

/**
 * Sets how a step moves on — one of navigationOf's shapes (not 'branches').
 * By button: one arrow per button testing its key, in the buttons' order, the
 * last button's being the "otherwise" — so the step always goes somewhere.
 */
export function setNavigation(flow, stepKey, nav) {
  const n = nav || {}
  return mapStep(flow, stepKey, (s) => {
    let transitions
    if (n.mode === 'buttons') {
      const buttons = buttonsOf(s)
      const routes = n.routes || {}
      transitions = buttons.map((b, i) => (i === buttons.length - 1
        ? { when: null, target: routes[b.key] || '' }
        : { when: { field: BUTTON_FIELD, op: '=', value: b.key }, target: routes[b.key] || '' }))
    } else {
      transitions = n.mode === 'decide' ? [{ when: null, decide: n.decide || '', targets: n.targets || [] }]
        : n.mode === 'end' ? [{ when: null, target: FLOW_END }]
          : n.mode === 'screen' ? [{ when: null, target: n.target || '' }]
            : []
    }
    return { ...s, transitions }
  })
}

/** A test in words: "Type is contractor". */
export function describeWhen(when, fieldLabel) {
  if (!when) return 'otherwise'
  const op = FLOW_OPERATORS.find((o) => o.op === canonicalOperator(when.op))
  const name = fieldLabel || when.field
  if (op && VALUELESS_OPERATORS.includes(op.op)) return `${name} ${op.label}`
  return `${name} ${op ? op.label : when.op} ${when.value}`
}

function mapStep(flow, stepKey, fn) {
  return { ...flow, steps: flow.steps.map((s) => (s.stepKey === stepKey ? fn(s) : s)) }
}
