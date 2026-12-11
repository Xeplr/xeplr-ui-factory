// A DROPDOWN THAT DEPENDS ON ANOTHER — filterBy. What a screen may say, what
// it offers for the choice above, what a change above empties, and what is
// asked of the server. The hook is rendered for real with react-test-renderer.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { validateDocument, createScreen, addControl, setNodeProperty, screenFromSpec, filterOf, narrowOptions, clearStale } from '../src/model.js'
import { useFactoryScreen, normaliseOptions } from '../src/useFactoryScreen.js'
import { createFactoryApi } from '../src/remote.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Failure type → defect sub type → defect detail, each narrowed by the one above.
function form({ sub, detail, typeKind = 'dropdown' } = {}) {
  let doc = createScreen({ id: 'complaint_edit', name: 'Complaint', source: 'complaints' })
  const put = (type, props) => {
    const a = addControl(doc, type)
    doc = a.document
    Object.entries(props).forEach(([k, v]) => { doc = setNodeProperty(doc, a.node.id, `props.${k}`, v) })
    return a.node.id
  }
  put(typeKind, { name: 'failureTypeId', label: 'Failure type', data: { source: 'table', table: 'failure_types' } })
  put('dropdown', { name: 'defectSubTypeId', label: 'Defect sub type', data: { source: 'table', table: 'defect_sub_types', filterBy: { field: 'failureTypeId', column: 'failureTypeId' }, ...(sub || {}) } })
  if (detail !== false) put('dropdown', { name: 'defectDetailId', label: 'Defect detail', data: { source: 'table', table: 'defect_details', filterBy: { field: 'defectSubTypeId', column: 'subTypeId' }, ...(detail || {}) } })
  return doc
}
const at = (doc, name) => doc.nodes.find((n) => n.props.name === name)

console.log('what a screen may say')
{
  check('a dropdown narrowed by the one above: valid', errs(form()).length === 0, errs(form()).join('; '))
  check('…by a radio above: valid', errs(form({ typeKind: 'radio' })).length === 0, errs(form({ typeKind: 'radio' })).join('; '))
  check('a field that is not on the screen: refused', errs(form({ sub: { filterBy: { field: 'nope', column: 'x' } } })).some((e) => /filterBy\.field: "nope" is not a field/.test(e)))
  check('itself: refused', errs(form({ sub: { filterBy: { field: 'defectSubTypeId', column: 'x' } } })).some((e) => /names this field itself/.test(e)))
  check('a circle: refused', errs(form({ sub: { filterBy: { field: 'defectDetailId', column: 'x' } } })).some((e) => /goes round in a circle/.test(e)))
  check('a column that is the option itself: refused', errs(form({ sub: { filterBy: { field: 'failureTypeId', column: 'id' } } })).some((e) => /"id" is the option itself/.test(e)))
  check('a column that is not a name: refused', errs(form({ sub: { filterBy: { field: 'failureTypeId', column: 'a b' } } })).some((e) => /filterBy\.column: must name the column/.test(e)))
  check('anything else in it: refused', errs(form({ sub: { filterBy: { field: 'failureTypeId', column: 'x', op: 'eq' } } })).some((e) => /takes only "field" and "column"/.test(e)))
  const fixed = form({ detail: false })
  const onFixed = { ...fixed, nodes: fixed.nodes.map((n) => (n.props.name === 'defectSubTypeId' ? { ...n, props: { ...n.props, data: { source: 'static', options: [{ id: 'a', name: 'A' }], filterBy: { field: 'failureTypeId', column: 'x' } } } } : n)) }
  check('on a fixed list: refused', errs(onFixed).length > 0, 'accepted')
  const multi = form({ detail: false })
  const m = { ...multi, nodes: multi.nodes.map((n) => (n.props.name === 'defectSubTypeId' ? { ...n, type: 'multiselect' } : n)) }
  check('a multi-select that depends: refused', errs(m).some((e) => /a multi-select cannot depend/.test(e)), errs(m).join('; '))
  const onText = { ...form({ detail: false }), nodes: form({ detail: false }).nodes.map((n) => (n.props.name === 'failureTypeId' ? { ...n, type: 'text', props: { name: 'failureTypeId', label: 'Failure type' } } : n)) }
  check('depending on a text field: refused', errs(onText).some((e) => /"failureTypeId" is a text — a dropdown or a radio/.test(e)), errs(onText).join('; '))
}

console.log('\nthe entity spec')
{
  const spec = { name: 'Complaint', fields: [
    { label: 'Failure type', type: 'dropdown', table: 'failure_types' },
    { label: 'Defect sub type', type: 'dropdown', table: 'defect_sub_types', filterBy: 'failureTypeId' },
    { label: 'Defect detail', type: 'dropdown', table: 'defect_details', filterBy: { field: 'defectSubTypeId', column: 'subTypeId' } }
  ] }
  const edit = screenFromSpec({ id: 'complaint_edit', source: 'complaints', ...spec })
  const nodes = edit.nodes
  const sub = nodes.find((n) => n.props && n.props.name === 'defectSubTypeId')
  const det = nodes.find((n) => n.props && n.props.name === 'defectDetailId')
  check('a name: the field above, in a column of the same name', sub && same(sub.props.data.filterBy, { field: 'failureTypeId', column: 'failureTypeId' }))
  check('{ field, column } as written', det && same(det.props.data.filterBy, { field: 'defectSubTypeId', column: 'subTypeId' }))
  check('…and the screen is valid', errs(edit).length === 0, errs(edit).join('; '))
  let threw = null
  try { screenFromSpec({ name: 'X', fields: [{ label: 'Kind', type: 'dropdown', options: ['a'], filterBy: 'y' }] }) } catch (e) { threw = e.message }
  check('filterBy without a table: refused', /filterBy narrows a "table" dropdown/.test(threw || ''), threw)
}

const TYPES = [{ id: 'ft1', name: 'Dimension' }, { id: 'ft2', name: 'Surface' }]
const SUBS = [
  { id: 's1', name: 'Oversize', failureTypeId: 'ft1' }, { id: 's2', name: 'Undersize', failureTypeId: 'ft1' },
  { id: 's3', name: 'Scratch', failureTypeId: 'ft2' }, { id: 's4', name: 'Orphan', failureTypeId: null }
]
const DETAILS = [{ id: 'd1', name: 'Bore', subTypeId: 's1' }, { id: 'd2', name: 'Deep', subTypeId: 's3' }]

console.log('\nwhat it offers (model)')
{
  const doc = form()
  const sub = at(doc, 'defectSubTypeId')
  check('no filterBy: every row', narrowOptions(at(doc, 'failureTypeId'), TYPES, {}).length === 2)
  check('filterOf: its filterBy, or null', same(filterOf(sub), { field: 'failureTypeId', column: 'failureTypeId' }) && filterOf(at(doc, 'failureTypeId')) === null)
  check('nothing chosen above: nothing', narrowOptions(sub, SUBS, {}).length === 0 && narrowOptions(sub, SUBS, { failureTypeId: '' }).length === 0)
  check('the rows for the choice above', same(narrowOptions(sub, SUBS, { failureTypeId: 'ft1' }).map((o) => o.id), ['s1', 's2']))
  check('ids matched as text: a number above finds "7"', narrowOptions(sub, [{ id: 'x', name: 'X', failureTypeId: '7' }], { failureTypeId: 7 }).length === 1)
  check('rows without the column (an older server): every row', narrowOptions(sub, TYPES, { failureTypeId: 'ft1' }).length === 2)
  const items = (n) => ({ failureTypeId: TYPES, defectSubTypeId: SUBS, defectDetailId: DETAILS })[n.props.name]
  const v = { failureTypeId: 'ft2', defectSubTypeId: 's1', defectDetailId: 'd1' }
  const out = clearStale(doc.nodes, v, 'failureTypeId', items)
  check('a change above empties the one below, and the one below that', out.defectSubTypeId === null && out.defectDetailId === null && out !== v)
  check('…as null, so a save sends it', 'defectSubTypeId' in out && 'defectDetailId' in out)
  const kept = clearStale(doc.nodes, { failureTypeId: 'ft1', defectSubTypeId: 's1', defectDetailId: 'd1' }, 'failureTypeId', items)
  check('a choice still offered: kept, the same object', kept.defectSubTypeId === 's1' && kept.defectDetailId === 'd1')
  const loading = clearStale(doc.nodes, v, 'failureTypeId', () => null)
  check('rows still loading: nothing emptied', loading === v)
  check('normaliseOptions keeps the column asked for, and only it', same(normaliseOptions([{ id: 's1', name: 'A', failureTypeId: 'ft1', secret: 1 }], 'failureTypeId'), [{ id: 's1', name: 'A', failureTypeId: 'ft1' }]) &&
    same(normaliseOptions([{ id: 's1', name: 'A', failureTypeId: 'ft1' }]), [{ id: 's1', name: 'A' }]))
}

function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
async function mount(props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}

console.log('\nthe screen (useFactoryScreen)')
{
  const asked = []
  const fetchOptions = async ({ table, with: column }) => {
    asked.push(column ? `${table}?with=${column}` : table)
    return ({ failure_types: TYPES, defect_sub_types: SUBS, defect_details: DETAILS })[table]
  }
  const doc = form()
  const m = await mount({ document: doc, fetchOptions })
  const c = () => m.out.current
  check('asked once a table, with the column it narrows by', same(asked.sort(), ['defect_details?with=subTypeId', 'defect_sub_types?with=failureTypeId', 'failure_types']), asked.join(', '))
  const sub = at(doc, 'defectSubTypeId')
  check('nothing chosen above: no choices, and what to choose first', c().choicesFor(sub).items.length === 0 && c().choicesFor(sub).waiting === 'Choose Failure type first')
  check('optionsFor still has every row — what a list shows a saved id as', c().optionsFor(sub).items.length === 4)
  await act(async () => { c().setValue(at(doc, 'failureTypeId'), 'ft1') })
  check('a type chosen: its sub types, nothing waiting', same(c().choicesFor(sub).items.map((o) => o.id), ['s1', 's2']) && !c().choicesFor(sub).waiting)
  await act(async () => { c().setValue(sub, 's2') })
  check('a sub type chosen', c().values.defectSubTypeId === 's2')
  await act(async () => { c().setValue(at(doc, 'failureTypeId'), 'ft2') })
  check('another type: the sub type it does not have is emptied', c().values.defectSubTypeId === null)
  check('…and offered the new type\'s', same(c().choicesFor(sub).items.map((o) => o.id), ['s3']))
  await act(async () => { c().setValue(sub, 's3') })
  await act(async () => { c().setValue(at(doc, 'defectDetailId'), 'd2') })
  await act(async () => { c().setValue(at(doc, 'failureTypeId'), 'ft2') })
  check('the same type again: nothing emptied', c().values.defectSubTypeId === 's3' && c().values.defectDetailId === 'd2')
  await m.unmount()

  // A record saved with a pair that does not belong: shown as wrong, not hidden.
  const r = await mount({ document: doc, fetchOptions, record: { id: 'c1', failureTypeId: 'ft2', defectSubTypeId: 's1' } })
  check('a saved sub type of another type: an error on it, so Save says why', /must be one of the options/.test(r.out.current.allErrors.defectSubTypeId || ''), JSON.stringify(r.out.current.allErrors))
  await r.unmount()
}

console.log('\nwhat is asked of the server (remote)')
{
  const seen = []
  const api = createFactoryApi({ base: '/api/factory', fetch: async (url) => { seen.push(url); return [] } })
  await api.fetchOptions({ table: 'defect_sub_types', with: 'failureTypeId' })
  await api.fetchOptions({ table: 'failure_types' })
  check('with a column: ?with=', /\/options\/defect_sub_types\?with=failureTypeId$/.test(seen[0]), seen[0])
  check('without: no query at all', /\/options\/failure_types$/.test(seen[1]), seen[1])
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
