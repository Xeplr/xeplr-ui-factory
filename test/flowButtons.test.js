// A FLOW STEP'S OWN BUTTONS in the designer — Approve / Send back instead of
// Next, and navigation by the button pressed (workflow-engine 5.4).
//
// The buttons go through every load and save as they came; "By the button
// pressed" writes one arrow per button testing `action`, and reads them back;
// renaming or removing a button takes its arrow with it; a step whose
// function decides keeps its buttons and its function.
//
// Plain script: prints its checks, exits non-zero on failure.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { createFlowsApi, asFlow } from '../src/flows.js'
import {
  FLOW_END, validateFlow, navigationOf, setNavigation,
  buttonKey, buttonKeyProblem, addButton, setButton, moveButton, removeButton, isButtonTest
} from '../src/flow.js'
import { useFlowBuilder } from '../src/useFlowBuilder.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail !== undefined ? ' — ' + JSON.stringify(detail) : '')) }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const sameRoutes = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((k) => a[k] === b[k])

const SCREENS = ['complaint_edit']
const BUTTONS = [
  { key: 'approve', label: 'Approve', tone: 'primary' },
  { key: 'send_back', label: 'Send back', note: 'required' },
  { key: 'revoke', label: 'Revoke', tone: 'danger', note: 'optional' }
]
const BY_BUTTON = [
  { when: { field: 'action', op: '=', value: 'send_back' }, target: 'd4' },
  { when: { field: 'action', op: '=', value: 'revoke' }, target: FLOW_END },
  { when: null, target: 'd6' }
]
const row = () => ({ key: 'cms_8d', name: '8D', status: 'draft', steps: [
  { stepKey: 'd4', label: 'D4', screen: 'complaint_edit', transitions: [{ when: null, target: 'd5' }] },
  { stepKey: 'd5', label: 'D5', screen: 'complaint_edit', buttons: BUTTONS, transitions: BY_BUTTON },
  { stepKey: 'd6', label: 'D6', screen: 'complaint_edit', transitions: [] }
] })
const d5 = (flow) => flow.steps.find((s) => s.stepKey === 'd5')

console.log('\nbuttons go through every load and save')
{
  const flow = asFlow(row())
  check('loaded as they came', same(d5(flow).buttons, BUTTONS))
  check('the flow makes sense', validateFlow(flow, { screens: SCREENS }).ok, validateFlow(flow, { screens: SCREENS }).errors)
  let sent = null
  const api = createFlowsApi({ fetch: async (url, o) => { sent = JSON.parse(o.body); return { ...row(), steps: sent.steps } } })
  const back = await api.saveFlow(flow)
  const out = sent.steps.find((s) => s.stepKey === 'd5')
  check('sent to the server with the step', same(out.buttons, BUTTONS))
  check('...its arrows exactly as they were', same(out.transitions, BY_BUTTON))
  check('...and read back the same', same(d5(back).buttons, BUTTONS) && same(d5(back).transitions, BY_BUTTON))
  check('a step without buttons sends none', !('buttons' in sent.steps[0]))
}

console.log('\nnavigation by the button pressed')
{
  const flow = asFlow(row())
  const nav = navigationOf(d5(flow))
  check('arrows testing the button are read as "By the button pressed"', nav.mode === 'buttons', nav)
  check('...each button where it leads; the one with no arrow of its own by "otherwise"',
    same(nav.routes, { approve: 'd6', send_back: 'd4', revoke: FLOW_END }), nav.routes)
  check('the engine\'s own spelling ("eq") reads the same',
    navigationOf({ ...d5(flow), transitions: BY_BUTTON.map((t) => (t.when ? { ...t, when: { ...t.when, op: 'eq' } } : t)) }).mode === 'buttons')
  check('...and is not refused', validateFlow({ ...flow, steps: flow.steps.map((s) => (s.stepKey === 'd5' ? { ...s, transitions: BY_BUTTON.map((t) => (t.when ? { ...t, when: { ...t.when, op: 'eq' } } : t)) } : s)) }, { screens: SCREENS }).ok)

  const set = setNavigation(flow, 'd5', { mode: 'buttons', routes: { approve: 'd6', send_back: 'd4', revoke: FLOW_END } })
  const ts = d5(set).transitions
  check('choosing writes one arrow per button, in their order, the last one "otherwise"', same(ts, [
    { when: { field: 'action', op: '=', value: 'approve' }, target: 'd6' },
    { when: { field: 'action', op: '=', value: 'send_back' }, target: 'd4' },
    { when: null, target: FLOW_END }
  ]), ts)
  check('...which reads back as the same choice', same(navigationOf(d5(set)).routes, { approve: 'd6', send_back: 'd4', revoke: FLOW_END }))
  check('...and makes sense', validateFlow(set, { screens: SCREENS }).ok, validateFlow(set, { screens: SCREENS }).errors)

  const field = { ...d5(flow), transitions: [{ when: { field: 'severity', op: '=', value: 'high' }, target: 'd4' }, ...BY_BUTTON] }
  check('arrows that also test a field stay branches, never flattened', navigationOf(field).mode === 'branches')
  const ghost = { ...d5(flow), transitions: [{ when: { field: 'action', op: '=', value: 'escalate' }, target: 'd4' }, { when: null, target: 'd6' }] }
  check('an arrow for a button the step does not have stays a branch', navigationOf(ghost).mode === 'branches')
  check('...and is named as a problem', validateFlow({ ...flow, steps: flow.steps.map((s) => (s.stepKey === 'd5' ? ghost : s)) }).errors.some((e) => /does not have/.test(e.message)))
  check('a step with buttons and one arrow still goes to one screen',
    navigationOf({ ...d5(flow), transitions: [{ when: null, target: 'd6' }] }).mode === 'screen')
  const noOtherwise = { ...d5(flow), transitions: BY_BUTTON.slice(0, 2) }
  check('a button with no arrow and no "otherwise" goes nowhere — said so',
    validateFlow({ ...flow, steps: flow.steps.map((s) => (s.stepKey === 'd5' ? noOtherwise : s)) }).errors.some((e) => /Approve.*goes nowhere/.test(e.message)))
  check('existing modes are untouched: one screen', same(d5(setNavigation(flow, 'd5', { mode: 'screen', target: 'd6' })).transitions, [{ when: null, target: 'd6' }]))
  check('...finish', navigationOf(d5(setNavigation(flow, 'd5', { mode: 'end' }))).mode === 'end')
  check('...a step with no buttons and an "action" field is branches, as before',
    navigationOf({ transitions: BY_BUTTON }).mode === 'branches')
}

console.log('\nrenaming or removing a button takes its arrow with it')
{
  const flow = asFlow(row())
  const renamed = setButton(flow, 'd5', 'send_back', { key: 'return_to_d4' })
  check('the button has its new key', d5(renamed).buttons[1].key === 'return_to_d4' && d5(renamed).buttons[1].label === 'Send back')
  check('...and its arrow tests it', d5(renamed).transitions[0].when.value === 'return_to_d4' && d5(renamed).transitions[0].target === 'd4')
  check('...the other arrows are as they were', same(d5(renamed).transitions.slice(1), BY_BUTTON.slice(1)))
  check('...still by the button pressed', same(navigationOf(d5(renamed)).routes, { approve: 'd6', return_to_d4: 'd4', revoke: FLOW_END }))
  const relabelled = setButton(flow, 'd5', 'approve', { label: 'Accept', tone: '', note: 'optional' })
  check('a label, a tone and a note change; no tone is none', same(d5(relabelled).buttons[0], { key: 'approve', label: 'Accept', note: 'optional' }))
  check('...and the arrows do not move', same(d5(relabelled).transitions, BY_BUTTON))

  const removed = removeButton(flow, 'd5', 'send_back')
  check('removing a button removes its arrow', !d5(removed).transitions.some((t) => t.when && t.when.value === 'send_back'))
  check('...keeps the others', same(navigationOf(d5(removed)).routes, { approve: 'd6', revoke: FLOW_END }))
  check('...and makes sense', validateFlow(removed, { screens: SCREENS }).ok, validateFlow(removed, { screens: SCREENS }).errors)
  let none = removeButton(removed, 'd5', 'revoke')
  none = removeButton(none, 'd5', 'approve')
  check('with none left, the step has the usual Next, to where "otherwise" went',
    !('buttons' in d5(none)) && navigationOf(d5(none)).mode === 'screen' && navigationOf(d5(none)).target === 'd6')

  const moved = moveButton(flow, 'd5', 'revoke', -1)
  check('moving a button changes the order', d5(moved).buttons.map((b) => b.key).join() === 'approve,revoke,send_back')
  check('...its arrows still go where they went', sameRoutes(navigationOf(d5(moved)).routes, { approve: 'd6', send_back: 'd4', revoke: FLOW_END }))
  check('...not past the ends', moveButton(flow, 'd5', 'approve', -1) === flow || same(d5(moveButton(flow, 'd5', 'approve', -1)).buttons, BUTTONS))

  const { flow: added, button } = addButton(flow, 'd5', { label: 'Send back' })
  check('a new button\'s key is made from its label, unique', button.key === 'send_back_2' && button.label === 'Send back', button)
  check('...and it goes where "otherwise" goes until chosen', navigationOf(d5(added)).routes.send_back_2 === 'd6')
  check('keys from labels', buttonKey('Approve & sign') === 'approve_sign' && buttonKey('8D done') === 'button_8d_done' && buttonKey('') === 'button')
  check('a key that clashes or breaks the rule is refused',
    Boolean(buttonKeyProblem(d5(flow), 'approve', 'revoke')) && Boolean(buttonKeyProblem(d5(flow), 'Send Back')) && !buttonKeyProblem(d5(flow), 'approve', 'approve'))
  check('two buttons with one key are a problem', !validateFlow({ ...flow, steps: flow.steps.map((s) => (s.stepKey === 'd5' ? { ...s, buttons: [...BUTTONS, { key: 'approve', label: 'Again' }] } : s)) }).ok)
  check('a note that is not optional or required is a problem', !validateFlow({ ...flow, steps: flow.steps.map((s) => (s.stepKey === 'd5' ? { ...s, buttons: [{ key: 'ok', label: 'OK', note: 'always' }] } : s)) }).ok)
  check('isButtonTest knows a button test', isButtonTest(BY_BUTTON[0].when) && !isButtonTest(null) && !isButtonTest({ field: 'action', op: '!=', value: 'x' }))
}

console.log('\na step whose function decides keeps its buttons')
{
  const decide = [{ when: null, decide: 'routeByAction', targets: ['d4', 'd6', FLOW_END] }]
  const r = row()
  r.steps[1] = { ...r.steps[1], transitions: decide }
  const flow = asFlow(r)
  check('read as "a function decides", not by button', navigationOf(d5(flow)).mode === 'decide' && navigationOf(d5(flow)).decide === 'routeByAction')
  check('...with its buttons', same(d5(flow).buttons, BUTTONS))
  let sent = null
  const api = createFlowsApi({ fetch: async (url, o) => { sent = JSON.parse(o.body); return { ...r, steps: sent.steps } } })
  const back = await api.saveFlow(flow)
  check('saved with both, exactly', same(sent.steps[1].buttons, BUTTONS) && same(sent.steps[1].transitions, decide))
  check('...and read back the same', same(d5(back).buttons, BUTTONS) && same(d5(back).transitions, decide) && navigationOf(d5(back)).mode === 'decide')
  check('renaming a button leaves the function alone', same(d5(setButton(flow, 'd5', 'approve', { key: 'accept' })).transitions, decide))
}

console.log('\nthe designer\'s controller')
{
  function Probe({ props, out }) { out.current = useFlowBuilder(props); return null }
  const out = { current: null }
  const saved = []
  await act(async () => { create(createElement(Probe, { props: { flow: asFlow(row()), screens: SCREENS.map((id) => ({ id, name: id })), onSave: async (f) => { saved.push(f) } }, out })) })
  await act(async () => { out.current.addButton('d4', { label: 'Approve' }) })
  check('adds a button to a step', same(out.current.flow.steps[0].buttons, [{ key: 'approve', label: 'Approve' }]))
  await act(async () => { out.current.setButton('d5', 'send_back', { key: 'back' }) })
  check('renames one, and its arrow', d5(out.current.flow).transitions[0].when.value === 'back')
  await act(async () => { out.current.moveButton('d5', 'revoke', -1) })
  check('moves one', d5(out.current.flow).buttons.map((b) => b.key).join() === 'approve,revoke,back')
  await act(async () => { out.current.removeButton('d5', 'revoke') })
  check('removes one, and its arrow', !d5(out.current.flow).transitions.some((t) => t.when && t.when.value === 'revoke'))
  await act(async () => { out.current.setNavigation('d5', { mode: 'buttons', routes: { approve: 'd6', back: 'd4' } }) })
  check('sets navigation by button', same(out.current.navigationOf(d5(out.current.flow)).routes, { approve: 'd6', back: 'd4' }))
  check('...and the flow still makes sense', out.current.validation.ok, out.current.validation.errors)
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
