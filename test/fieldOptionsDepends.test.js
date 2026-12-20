// A CHOICE FED BY A FUNCTION THAT DEPENDS ON OTHER FIELDS — data: { source:
// 'function', function, dependsOn: [names] }. A database's tables for the
// connection chosen above, its columns for the table. What a screen may say,
// the call the client makes, and the screen asking again as the fields above
// change (the hook rendered for real with react-test-renderer).
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { validateDocument, createScreen, addControl, setNodeProperty, dependsOnOf, dependsValues, clearStale } from '../src/model.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'
import { createFactoryApi } from '../src/remote.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Connection → table → key column: each a dropdown from a function, the last two depending on those above. */
function form(over = {}) {
  let doc = createScreen({ id: 'call_action_edit', name: 'Action', source: 'call_actions' })
  const add = (name, data, type = 'dropdown') => {
    const a = addControl(doc, type)
    doc = a.document
    doc = setNodeProperty(doc, a.node.id, 'props.name', name)
    doc = setNodeProperty(doc, a.node.id, 'props.label', name)
    if (data) doc = setNodeProperty(doc, a.node.id, 'props.data', data)
  }
  add('name', null, 'text')
  add('connectionInfoId', { source: 'function', function: 'databaseConnections' })
  add('tableName', over.table || { source: 'function', function: 'databaseTables', dependsOn: ['connectionInfoId'] })
  add('keyColumn', over.key || { source: 'function', function: 'tableColumns', dependsOn: ['connectionInfoId', 'tableName'] })
  return doc
}

console.log('what a screen may say')
{
  check('dependsOn on a function source: valid', errs(form()).length === 0, errs(form()).join('; '))
  check('an empty list: refused', errs(form({ table: { source: 'function', function: 'f', dependsOn: [] } })).some((e) => /dependsOn: must list the fields/.test(e)))
  check('not a list: refused', errs(form({ table: { source: 'function', function: 'f', dependsOn: 'connectionInfoId' } })).some((e) => /dependsOn: must list/.test(e)))
  check('a name that is not a name: refused', errs(form({ table: { source: 'function', function: 'f', dependsOn: ['a b'] } })).some((e) => /dependsOn\[0\]: must be a field's name/.test(e)))
  check('a name twice: refused', errs(form({ table: { source: 'function', function: 'f', dependsOn: ['connectionInfoId', 'connectionInfoId'] } })).some((e) => /listed twice/.test(e)))
  check('a field not on the screen: refused', errs(form({ table: { source: 'function', function: 'f', dependsOn: ['nowhere'] } })).some((e) => /"nowhere" is not a field on this screen/.test(e)))
  check('itself: refused', errs(form({ table: { source: 'function', function: 'f', dependsOn: ['tableName'] } })).some((e) => /names this field itself/.test(e)))
  check('a circle: refused', errs(form({ table: { source: 'function', function: 'f', dependsOn: ['keyColumn'] } })).some((e) => /goes round in a circle/.test(e)))
  check('on a table source: still refused (filterBy is that one\'s)', errs(form({ table: { source: 'table', table: 't', dependsOn: ['connectionInfoId'] } })).some((e) => /takes only "table" and "filterBy"/.test(e)))
}

console.log('\nthe values a function is given')
{
  const doc = form()
  const table = doc.nodes.find((n) => n.props.name === 'tableName')
  const key = doc.nodes.find((n) => n.props.name === 'keyColumn')
  const conn = doc.nodes.find((n) => n.props.name === 'connectionInfoId')
  check('dependsOnOf lists them; none for one that depends on nothing', same(dependsOnOf(key), ['connectionInfoId', 'tableName']) && same(dependsOnOf(conn), []))
  check('only the fields named, nothing else of the form', same(dependsValues(table, { connectionInfoId: 'c1', name: 'secret words' }), { connectionInfoId: 'c1' }))
  check('one blank: null (nothing to ask for)', dependsValues(key, { connectionInfoId: 'c1', tableName: '' }) === null)
  check('depends on nothing: undefined', dependsValues(conn, {}) === undefined)
  const inputs = doc.nodes
  const before = { connectionInfoId: 'c1', tableName: 'shipments', keyColumn: 'awb' }
  const changed = clearStale(inputs, { ...before, connectionInfoId: 'c2' }, 'connectionInfoId', () => null, before)
  check('a changed connection empties the table, and so the key column', changed.tableName === null && changed.keyColumn === null, JSON.stringify(changed))
  const kept = clearStale(inputs, { ...before }, 'connectionInfoId', () => null, before)
  check('set again to the same value: nothing emptied', kept.tableName === 'shipments' && kept.keyColumn === 'awb')
  const noPrevious = clearStale(inputs, { ...before, connectionInfoId: 'c2' }, 'connectionInfoId', () => null)
  check('a caller that gives no previous values: nothing emptied (older callers)', noPrevious.tableName === 'shipments')
}

console.log('\nthe call the client makes')
{
  const seen = []
  const api = createFactoryApi({ fetch: async (url) => { seen.push(url); return { dataArray: [] } }, base: '/api' })
  await api.fetchFieldOptions({ screen: 'call_action_edit', field: 'tableName', values: { connectionInfoId: 'c1' } })
  await api.fetchFieldOptions({ screen: 'call_action_edit', field: 'connectionInfoId' })
  check('the values go with it, as JSON in ?values=', seen[0] === '/api/factory/fields/call_action_edit/tableName/options?values=' + encodeURIComponent('{"connectionInfoId":"c1"}'), seen[0])
  check('none given: no query, as before', seen[1] === '/api/factory/fields/call_action_edit/connectionInfoId/options', seen[1])
}

function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
async function mount(props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  await act(async () => {})
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}

console.log('\nthe screen asks again as the fields above change (useFactoryScreen)')
{
  const doc = form()
  const byName = (n) => doc.nodes.find((x) => x.props.name === n)
  const asked = []
  const signals = []
  const TABLES = { c1: ['shipments', 'orders'], c2: ['parcels'] }
  const m = await mount({
    document: doc,
    record: { connectionInfoId: 'c1', tableName: 'shipments', keyColumn: 'awb' },
    fetchFieldOptions: async (a) => {
      asked.push([a.field, a.values || null])
      signals.push([a.field, a.signal])
      if (a.field === 'connectionInfoId') return [{ id: 'c1', name: 'Ops DB' }, { id: 'c2', name: 'Archive' }]
      if (a.field === 'tableName') return TABLES[a.values.connectionInfoId]
      return [a.values.tableName + '.awb', a.values.tableName + '.status']
    }
  })
  const opts = (n) => m.out.current.optionsFor(byName(n))
  check('a saved record: each asked with the values it depends on',
    same(asked.slice().sort(), [['connectionInfoId', null], ['keyColumn', { connectionInfoId: 'c1', tableName: 'shipments' }], ['tableName', { connectionInfoId: 'c1' }]].sort()), JSON.stringify(asked))
  check('…the saved connection\'s tables offered', same(opts('tableName').items.map((o) => o.id), ['shipments', 'orders']), JSON.stringify(opts('tableName')))

  asked.length = 0
  await act(async () => { m.out.current.setValue(byName('connectionInfoId'), 'c2') })
  await act(async () => {})
  check('a new connection: the table and key column emptied', m.out.current.values.tableName === null && m.out.current.values.keyColumn === null, JSON.stringify(m.out.current.values))
  check('…its tables asked for; the key column not asked (no table yet)', same(asked, [['tableName', { connectionInfoId: 'c2' }]]), JSON.stringify(asked))
  check('…and offered', same(opts('tableName').items.map((o) => o.id), ['parcels']))
  check('…the key column offers nothing', opts('keyColumn').items.length === 0 && !opts('keyColumn').loading)
  const oldTables = signals.filter(([f]) => f === 'tableName')[0][1]
  check('the request for the old connection\'s tables was aborted', oldTables.aborted === true)

  asked.length = 0
  await act(async () => { m.out.current.setValue(byName('tableName'), 'parcels') })
  await act(async () => {})
  check('a table chosen: its columns asked for, with both values', same(asked, [['keyColumn', { connectionInfoId: 'c2', tableName: 'parcels' }]]), JSON.stringify(asked))
  check('…and offered', same(opts('keyColumn').items.map((o) => o.id), ['parcels.awb', 'parcels.status']))

  asked.length = 0
  await act(async () => { m.out.current.setValue(byName('name'), 'Courier updates') })
  await act(async () => {})
  check('typing in a field nothing depends on asks for nothing', asked.length === 0, JSON.stringify(asked))

  const last = signals[signals.length - 1][1]
  await m.unmount()
  check('leaving the screen stops the request', last.aborted === true)
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
