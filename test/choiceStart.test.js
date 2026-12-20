// A CHOICE IN A POPUP: drawn as a dropdown or every option at once (radio),
// and where it starts — the record's value, else its only option. Fed by a
// function: once its entries come (fedChoiceStart).
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { validateDocument, createScreen, addControl, setNodeProperty, askFieldStart, fedChoiceStart, CHOICE_DISPLAYS } from '../src/model.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)
function screen(field) {
  const doc = createScreen({ id: 'order_view', name: 'Order', source: 'orders' })
  const added = addControl(doc, 'buttons')
  return setNodeProperty(added.document, added.node.id, 'props.buttons', [{ id: 'costs', label: 'Costs', action: 'editOrderCosts', ask: { title: 'Costs', fields: [field] } }])
}
const KIND = { name: 'kind', label: 'Cost', type: 'choice', options: [{ value: 'shipping', label: 'Shipping' }, { value: 'box', label: 'Box' }] }

console.log('display')
check('dropdown and radio are the ways', CHOICE_DISPLAYS.join() === 'dropdown,radio')
check('radio: taken', !errs(screen({ ...KIND, display: 'radio' })).length, errs(screen({ ...KIND, display: 'radio' })).join('; '))
check('another way: refused', errs(screen({ ...KIND, display: 'tiles' })).some((e) => /display: must be one of: dropdown, radio/.test(e)))
check('on a text field: refused', errs(screen({ name: 'x', label: 'X', type: 'text', display: 'radio' })).some((e) => /display: is for a choice/.test(e)))
check('on a fed choice: taken', !errs(screen({ name: 'tripNo', label: 'Trip', type: 'choice', optionsFrom: 'orderCostTrips', display: 'radio' })).length)

check('ask.confirm: a short text, taken', !errs((() => { const d = screen(KIND); d.nodes[0].props.buttons[0].ask.confirm = 'Add cost'; return d })()).length)
check('ask.confirm: not text, refused', errs((() => { const d = screen(KIND); d.nodes[0].props.buttons[0].ask.confirm = 3; return d })()).some((e) => /ask.confirm: must be a string/.test(e)))

console.log('where a listed choice starts')
check('the record\'s value, when it is an option', askFieldStart({ ...KIND, fill: 'kind' }, { kind: 'box' }) === 'box')
check('not an option: nothing', askFieldStart({ ...KIND, fill: 'kind' }, { kind: 'gold' }) === '')
check('no value, several options: nothing', askFieldStart(KIND, {}) === '')
check('one option only: on it', askFieldStart({ name: 'k', label: 'K', type: 'choice', options: ['only'] }, {}) === 'only')

console.log('where a fed choice starts, once its entries come')
const TRIP = { name: 'tripNo', label: 'Trip', type: 'choice', optionsFrom: 'orderCostTrips', fill: 'currentTripNo' }
const three = [{ id: '1', label: 'Trip 1' }, { id: '2', label: 'Trip 2' }, { id: '3', label: 'Trip 3' }]
check('it starts empty before they come', askFieldStart(TRIP, { currentTripNo: 3 }) === '')
check('the record\'s value, when offered (a number matched as text)', fedChoiceStart(TRIP, three, { currentTripNo: 3 }) === '3')
check('not offered: nothing, with several', fedChoiceStart(TRIP, three, { currentTripNo: 9 }) === '')
check('one entry only: on it', fedChoiceStart(TRIP, [{ id: '1', label: 'Trip 1' }], { currentTripNo: null }) === '1')
check('no fill, one entry: on it', fedChoiceStart({ ...TRIP, fill: undefined }, [{ id: 'a' }], {}) === 'a')
check('chosen already: kept', fedChoiceStart(TRIP, three, { currentTripNo: 3 }, '2') === '2')
check('none: nothing', fedChoiceStart(TRIP, [], {}) === '')

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
