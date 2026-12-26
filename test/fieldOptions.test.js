// A CHOICE FED BY A FUNCTION — data: { source: 'function', function }. What a
// screen may say, which functions it names, what an answer becomes, the column
// it saves into, the call the client makes, and the screen asking for the
// options (the hook rendered for real with react-test-renderer).
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import {
  validateDocument, createScreen, addControl, setNodeProperty, nodeFunctions, functionProblems,
  fieldOptionsOf, FIELD_OPTIONS_EVENT, MAX_FIELD_OPTIONS, tableForScreen, validateValues
} from '../src/model.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'
import { createFactoryApi } from '../src/remote.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function form(data, type = 'dropdown') {
  let doc = createScreen({ id: 'interview_edit', name: 'Interview', source: 'interviews' })
  const a = addControl(doc, type)
  doc = a.document
  doc = setNodeProperty(doc, a.node.id, 'props.name', 'invitationEmail')
  doc = setNodeProperty(doc, a.node.id, 'props.label', 'Invitation email')
  doc = setNodeProperty(doc, a.node.id, 'props.data', data)
  return doc
}

console.log('what a screen may say')
{
  const ok = form({ source: 'function', function: 'emailTemplateOptions' })
  check('a dropdown from a function: valid', errs(ok).length === 0, errs(ok).join('; '))
  check('…a radio and a multi-select too', errs(form({ source: 'function', function: 'f' }, 'radio')).length === 0 && errs(form({ source: 'function', function: 'f' }, 'multiselect')).length === 0)
  check('no function named: refused', errs(form({ source: 'function' })).some((e) => /data\.function: must name the function/.test(e)))
  check('anything else on it: refused', errs(form({ source: 'function', function: 'f', filterBy: 'x' })).some((e) => /takes only "function"/.test(e)))
  check('an unknown source: refused, naming all three', errs(form({ source: 'magic' })).some((e) => /"static", "table" or "function"/.test(e)))
}

console.log('\nthe function it names')
{
  const doc = form({ source: 'function', function: 'emailTemplateOptions' })
  check('nodeFunctions lists it under "fieldOptions"', same(nodeFunctions(doc).map((f) => [f.event, f.name]), [[FIELD_OPTIONS_EVENT, 'emailTemplateOptions']]))
  const missing = functionProblems(doc, [])
  check('not registered: a problem, so publishing is refused', missing.length === 1 && /emailTemplateOptions/.test(JSON.stringify(missing)), JSON.stringify(missing))
  check('registered for that event: no problem', functionProblems(doc, [{ name: 'emailTemplateOptions', event: 'fieldOptions' }]).length === 0)
  check('registered for another event: still a problem', functionProblems(doc, [{ name: 'emailTemplateOptions', event: 'listRows' }]).length === 1)
}

console.log('\nwhat an answer becomes')
{
  check('{ id, name } kept; ids as text', same(fieldOptionsOf([{ id: 1, name: 'One' }, { id: 'b', name: 'Bee' }]), [{ id: '1', name: 'One' }, { id: 'b', name: 'Bee' }]))
  check('a name alone is its own id; a bare string too', same(fieldOptionsOf([{ name: 'Interview invitation' }, 'Campus invite']), [{ id: 'Interview invitation', name: 'Interview invitation' }, { id: 'Campus invite', name: 'Campus invite' }]))
  check('{ options: [...] } is read too', same(fieldOptionsOf({ options: [{ id: 'x' }] }), [{ id: 'x', name: 'x' }]))
  check('repeats, empties and objects dropped; extra keys dropped', same(fieldOptionsOf([{ id: 'a', name: 'A', secret: 1 }, { id: 'a' }, { id: '' }, null, { id: { x: 1 } }]), [{ id: 'a', name: 'A' }]))
  check('at most MAX_FIELD_OPTIONS', fieldOptionsOf(Array.from({ length: MAX_FIELD_OPTIONS + 20 }, (_, i) => ({ id: 'o' + i }))).length === MAX_FIELD_OPTIONS)
  check('nothing sensible: no options', same(fieldOptionsOf(undefined), []) && same(fieldOptionsOf('x'), []))
}

console.log('\nthe column it saves into')
{
  const t = tableForScreen(form({ source: 'function', function: 'f' }))
  const col = t.columns.find((c) => c.name === 'invitationEmail')
  check('text, room for an id or a name (200)', col && col.type === 'varchar' && col.length === 200, JSON.stringify(col))
  let wide = form({ source: 'function', function: 'f' })
  wide = setNodeProperty(wide, wide.nodes[0].id, 'props.validation', { maxLength: 255 })
  check('…or the length it says: a column that was wider is kept', tableForScreen(wide).columns.find((c) => c.name === 'invitationEmail').length === 255 && errs(wide).length === 0, errs(wide).join('; '))
  check('a value longer than that is refused', validateValues(wide, { invitationEmail: 'x'.repeat(256) }).invitationEmail === 'Invitation email must be at most 255 characters' && !validateValues(wide, { invitationEmail: 'saved:12' }).invitationEmail, JSON.stringify(validateValues(wide, { invitationEmail: 'x'.repeat(256) })))
  let other = form({ source: 'static', options: [{ id: 'a', name: 'A' }] })
  other = setNodeProperty(other, other.nodes[0].id, 'props.validation', { minLength: 2 })
  check('other rules on a dropdown: refused', errs(other).some((e) => /minLength: is not a rule for "dropdown"/.test(e)), errs(other).join('; '))
}

console.log('\nthe call the client makes')
{
  const seen = []
  const api = createFactoryApi({ fetch: async (url, init) => { seen.push([url, init && init.method]); return { dataArray: [{ id: 'a', name: 'A' }] } }, base: '/api' })
  const rows = await api.fetchFieldOptions({ screen: 'interview_edit', field: 'invitationEmail' })
  check('GET /factory/fields/<screen>/<field>/options — never the function', seen[0][0] === '/api/factory/fields/interview_edit/invitationEmail/options' && (seen[0][1] || 'GET') === 'GET', JSON.stringify(seen))
  check('…answering the rows', Array.isArray(rows) && rows[0].id === 'a', JSON.stringify(rows))
  check('it is in screenProps', typeof api.screenProps.fetchFieldOptions === 'function')
}

function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
async function mount(props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  await act(async () => {})
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}

console.log('\nthe screen asks for the options (useFactoryScreen)')
{
  const doc = form({ source: 'function', function: 'emailTemplateOptions' })
  const asked = []
  let signal = null
  const m = await mount({
    document: doc,
    fetchOptions: async () => { throw new Error('a function-fed choice never asks for a table') },
    fetchFieldOptions: async (a) => { asked.push([a.screen, a.field]); signal = a.signal; return [{ name: 'Interview invitation' }, { id: 'Campus invite', name: 'Campus invite' }] }
  })
  const node = doc.nodes.find((n) => n.props.name === 'invitationEmail')
  const o = m.out.current.optionsFor(node)
  check('asked once, by screen and field', same(asked, [['interview_edit', 'invitationEmail']]), JSON.stringify(asked))
  check('its options, as { id, name }', same(o.items, [{ id: 'Interview invitation', name: 'Interview invitation' }, { id: 'Campus invite', name: 'Campus invite' }]) && !o.loading && !o.error, JSON.stringify(o))
  await m.unmount()
  check('leaving the screen stops the request', signal && signal.aborted === true)

  const failing = await mount({ document: doc, fetchFieldOptions: async () => { throw new Error('The store is not reachable') } })
  check('a failed answer: the field says so, with no options', failing.out.current.optionsFor(node).error === 'The store is not reachable' && failing.out.current.optionsFor(node).items.length === 0)
  await failing.unmount()

  const none = await mount({ document: doc })
  check('a host that gives no fetchFieldOptions: said, not silent', /No fetchFieldOptions/.test(none.out.current.optionsFor(node).error || ''))
  await none.unmount()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
