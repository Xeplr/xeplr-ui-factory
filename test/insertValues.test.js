// A TEXT FIELD WHOSE WORDS MAY HOLD {{values}} (insertValues): what a screen
// may say, which function feeds it (optionsSourceOf — one answer for the
// controller, the checker and the server), the controller asking it (with
// dependsOn). The box drawn — the message designers' ValueText — is checked
// in a browser: test/values.check.js (dev/values.html).
import React from 'react'
import TestRenderer, { act } from 'react-test-renderer'
import { validateDocument, optionsSourceOf, dependsValues, nodeFunctions, FIELD_OPTIONS_EVENT } from '../src/model.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'

let failed = 0
function check (label, ok, detail) {
  console.log((ok ? 'ok   ' : 'FAIL ') + label + (ok || detail === undefined ? '' : ' — ' + JSON.stringify(detail)))
  if (!ok) failed++
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true

const field = (props, type = 'text') => ({ id: props.name, type, x: 0.04, y: 0.1, w: 0.9, h: 0.08, z: 1, props: { label: props.name, ...props } })
const screen = (nodes) => ({ kind: 'xeplr-screen', version: 1, id: 'col_edit', name: 'Column', units: 'fraction', aspect: 1, width: 800, nodes })

// What a screen may say
const ok = screen([field({ name: 'actionId' }), field({ name: 'value', insertValues: { function: 'callValues', dependsOn: ['actionId'] } }), field({ name: 'note', insertValues: { function: 'callValues' } }, 'textarea')])
check('a text and a text area may take insertValues', validateDocument(ok).ok, validateDocument(ok).errors)
const errs = (nodes) => validateDocument(screen(nodes)).errors.map((e) => e.path + ': ' + e.message).join(' | ')
check('no function named: refused', /insertValues\.function: must name the function/.test(errs([field({ name: 'v', insertValues: { function: '1bad' } })])))
check('another key: refused', /takes only "function" and "dependsOn"/.test(errs([field({ name: 'v', insertValues: { function: 'f', options: [] } })])))
check('dependsOn on a field the screen lacks: refused', /insertValues\.dependsOn: "nope" is not a field on this screen/.test(errs([field({ name: 'v', insertValues: { function: 'f', dependsOn: ['nope'] } })])), errs([field({ name: 'v', insertValues: { function: 'f', dependsOn: ['nope'] } })]))
check('cleared in the designer (function blank): plain words, no error', validateDocument(screen([field({ name: 'v', insertValues: { function: '' } })])).ok)
check('a number field cannot take it', !validateDocument(screen([field({ name: 'n', insertValues: { function: 'f' } }, 'number')])).ok)

// Which function feeds a field
check('a text field\'s source: its function and dependsOn', JSON.stringify(optionsSourceOf(ok.nodes[1])) === JSON.stringify({ function: 'callValues', dependsOn: ['actionId'] }))
check('a function-fed dropdown answers the same way', JSON.stringify(optionsSourceOf({ type: 'dropdown', props: { data: { source: 'function', function: 'f' } } })) === JSON.stringify({ function: 'f', dependsOn: [] }))
check('a table dropdown, a plain text: none', optionsSourceOf({ type: 'dropdown', props: { data: { source: 'table', table: 't' } } }) === null && optionsSourceOf(ok.nodes[0]) === null)
check('dependsValues reads a text field\'s dependsOn', JSON.stringify(dependsValues(ok.nodes[1], { actionId: 'a1' })) === '{"actionId":"a1"}' && dependsValues(ok.nodes[1], {}) === null)
check('its function is one the screen names (checked at publish)', nodeFunctions(ok).some((f) => f.event === FIELD_OPTIONS_EVENT && f.name === 'callValues' && f.at === 'nodes[1].props.insertValues.function'))

// The controller asks it: once without dependsOn, with the values with it
const asked = []
let ctrl = null
function Probe ({ document, record }) {
  ctrl = useFactoryScreen({ document, record, fetchFieldOptions: async (q) => { asked.push({ field: q.field, values: q.values, signal: Boolean(q.signal) }); return [{ id: 'first_name', name: 'e.g. Vikas' }, { id: 'last_name', name: 'last_name' }] } })
  return null
}
let r
await act(async () => { r = TestRenderer.create(React.createElement(Probe, { document: ok, record: { actionId: 'a1', value: '' } })) })
await act(async () => { await new Promise((res) => setTimeout(res, 20)) })
check('asked for each, with a stop signal; the dependent one with its fields', asked.some((a) => a.field === 'note' && !a.values && a.signal) && asked.some((a) => a.field === 'value' && a.values && a.values.actionId === 'a1'), asked)
const offered = ctrl.optionsFor(ok.nodes[1])
check('the values offered', offered.items.map((i) => i.id).join() === 'first_name,last_name', offered)
await act(async () => { ctrl.setValue(ok.nodes[0], 'a2') })
await act(async () => { await new Promise((res) => setTimeout(res, 20)) })
check('asked again when what it depends on changes', asked.some((a) => a.field === 'value' && a.values && a.values.actionId === 'a2'))
await act(async () => { ctrl.setValue(ok.nodes[1], '{{first_name}} {{last_name}}') })
await act(async () => { ctrl.setValue(ok.nodes[0], 'a3') })
check('the words are kept when what it depends on changes (a choice would be emptied)', ctrl.values.value === '{{first_name}} {{last_name}}')
await act(async () => { ctrl.setValue(ok.nodes[1], 'CheckOutDrop') })
check('plain words save as typed', ctrl.values.value === 'CheckOutDrop' && ctrl.canSave !== false)
act(() => r.unmount())

if (failed) { console.error(failed + ' failed'); process.exit(1) }
console.log('all passed')
