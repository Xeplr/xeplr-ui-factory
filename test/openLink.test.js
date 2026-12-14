// A LIST ROW THAT OPENS AN ADDRESS (openLink) — a worked-out row (a task
// waiting for me) opens the place its function wrote in the row, not a screen.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { createScreen, addControl, setNodeProperty } from '../src/document.js'
import { validateDocument } from '../src/validateDocument.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

function listWith(props) {
  const added = addControl(createScreen({ id: 'my_work', name: 'My work' }), 'list')
  let doc = added.document
  for (const [k, v] of Object.entries(props)) doc = setNodeProperty(doc, added.node.id, 'props.' + k, v)
  return { doc, node: doc.nodes.find((n) => n.id === added.node.id) }
}
const problems = (doc) => { const r = validateDocument(doc); return (r.errors || []).map((e) => e.path + ' ' + e.message).join('; ') }

console.log('what the document may say')
{
  const ok = listWith({ rowsFrom: 'myWork', actions: [], rowOpen: true, openLink: 'link' })
  check('rowOpen with openLink and no editScreen: valid', !problems(ok.doc), problems(ok.doc))
  const none = listWith({ rowsFrom: 'myWork', actions: [], rowOpen: true })
  check('rowOpen with neither: refused, naming both', /editScreen/.test(problems(none.doc)) && /openLink/.test(problems(none.doc)))
  const noFn = listWith({ actions: [], openLink: 'link' })
  check('openLink without rowsFrom: refused', /openLink.*Rows from/.test(problems(noFn.doc)), problems(noFn.doc))
  const bad = listWith({ rowsFrom: 'myWork', actions: [], openLink: 'a link' })
  check('openLink that is not a field name: refused', /openLink.*field/.test(problems(bad.doc)), problems(bad.doc))
}

console.log('\nopening a row')
{
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
  const out = { current: null }
  const { doc, node } = listWith({ rowsFrom: 'myWork', actions: [], rowOpen: true, openLink: 'link' })
  const opened = []
  const props = { document: doc, fetchRows: async () => ({ rows: [{ id: 't1', link: '/journey/cms-8d/r1' }] }), onOpenRecord: (x) => opened.push(x) }
  await act(async () => { create(createElement(Probe, { props, out })) })
  await act(async () => { await out.current.openEditor(node, { id: 't1', link: '/journey/cms-8d/r1' }) })
  check('the app is asked to go to the row\'s address', opened.length === 1 && opened[0].link === '/journey/cms-8d/r1')
  check('...with the row, its id, and no screen', opened[0].record.id === 't1' && opened[0].id === 't1' && opened[0].screen === null)
  check('no popup opens', out.current.popup === null)
  let error = null
  await act(async () => { try { await out.current.openEditor(node, { id: 't2' }) } catch (e) { error = e } })
  check('a row with no address: says so, opens nothing', error && /no address/.test(error.message) && opened.length === 1)

  const out2 = { current: null }
  await act(async () => { create(createElement(Probe, { props: { ...props, onOpenRecord: undefined }, out: out2 })) })
  let error2 = null
  await act(async () => { try { await out2.current.openEditor(node, { id: 't1', link: '/x' }) } catch (e) { error2 = e } })
  check('no onOpenRecord: says the app must give one', error2 && /onOpenRecord/.test(error2.message))
}

const failed = results.filter((r) => !r[1]).length
console.log('\n' + (results.length - failed) + ' passed, ' + failed + ' failed')
process.exit(failed ? 1 : 0)
