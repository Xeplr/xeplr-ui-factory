// A LIST THAT READS ITS ROWS BESIDE IT (openIn "side") and a PROGRESS column
// (display "progress"). What a screen may say; that the controller opens the
// row's screen marked as beside the list and says which row is open; what a
// progress value reads as. What the browser draws (the panel at the right,
// the marked row, the bar, Esc, a phone's full screen) is test/sideList.check.js.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { validateDocument, createScreen, addControl, setNodeProperty, progressOf, COLUMN_DISPLAYS, LIST_OPEN_IN, CONTROLS } from '../src/model.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)

// A project's tasks: rows a function works out, a row opens the task's own screen.
function tasks(props = {}) {
  let doc = createScreen({ id: 'project_tasks', name: 'Tasks', source: 'projects' })
  const a = addControl(doc, 'list')
  doc = a.document
  const all = { title: 'Tasks', rowsFrom: 'projectTasks', actions: [], rowOpen: true, editScreen: 'task_view', openIn: 'side',
    columns: [{ field: 'title', label: 'Task' }, { field: 'progress', label: 'Done', display: 'progress', sortable: false }], ...props }
  Object.entries(all).forEach(([k, v]) => { doc = v === undefined ? doc : setNodeProperty(doc, a.node.id, `props.${k}`, v) })
  return { doc, id: a.node.id }
}

console.log('what a screen may say')
{
  check('openIn "side" is offered', LIST_OPEN_IN.includes('side') && CONTROLS.list.properties[0].fields.find((f) => f.path === 'props.openIn').options.some((o) => o.value === 'side'))
  check('a side list with its editScreen: valid', errs(tasks().doc).length === 0, errs(tasks().doc).join('; '))
  const bare = tasks(); const noEdit = { ...bare.doc, nodes: bare.doc.nodes.map((n) => ({ ...n, props: { ...n.props, editScreen: undefined } })) }
  check('side without an editScreen: refused, saying why', errs(noEdit).some((e) => /openIn: "side" opens a row's screen beside the list — give the list an "editScreen"/.test(e)), errs(noEdit).join('; '))
  check('another place: refused, naming the three', errs(tasks({ openIn: 'drawer' }).doc).some((e) => /openIn: must be "popup", "page" or "side"/.test(e)))
  check('popup and page still valid', errs(tasks({ openIn: 'popup' }).doc).length === 0 && errs(tasks({ openIn: 'page' }).doc).length === 0)
  check('"progress" is a column display', COLUMN_DISPLAYS.includes('progress'))
  check('a progress column with its own words (text) and a tone: valid', errs(tasks({ columns: [{ field: 'p', label: 'Done', display: 'progress', text: 'pText', tone: 'violet' }] }).doc).length === 0)
  check('a display it does not know: refused', errs(tasks({ columns: [{ field: 'p', label: 'P', display: 'bar' }] }).doc).some((e) => /display: must be one of: .*progress/.test(e)))
}

console.log('\nwhat a progress value reads as')
{
  const p = progressOf({ done: 3, of: 5, label: 'tasks' })
  check('3 of 5 tasks, 60%', p.words === '3 of 5 tasks' && p.ratio === 0.6 && !p.complete, JSON.stringify(p))
  check('no label: just the count', progressOf({ done: 1, of: 4 }).words === '1 of 4')
  check('all done: complete', progressOf({ done: 5, of: 5 }).complete === true)
  check('more done than asked: the bar stops at full', progressOf({ done: 7, of: 5 }).ratio === 1)
  check('nothing to do: 0 of 0, an empty bar, not complete', progressOf({ done: 0, of: 0 }).ratio === 0 && !progressOf({ done: 0, of: 0 }).complete)
  check('numbers as text are read', progressOf({ done: '2', of: '3' }).words === '2 of 3')
  check('anything else: null', progressOf(null) === null && progressOf(3) === null && progressOf({ done: -1, of: 2 }) === null && progressOf({ done: 'x', of: 2 }) === null && progressOf([1, 2]) === null)

}

function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
async function mount(props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}

console.log('\nthe controller: a row opened beside the list')
{
  const { doc, id } = tasks()
  let view = createScreen({ id: 'task_view', name: 'Task', source: 'tasks' })
  view = addControl(view, 'feed').document
  view = setNodeProperty(view, view.nodes[0].id, 'props.entriesFrom', 'taskFeed')
  const rows = [{ id: 't1', title: 'Survey' }, { id: 't2', title: 'Plans' }]
  const { out, unmount } = await mount({
    document: doc, record: { id: 'p1' }, screens: { task_view: view },
    fetchRows: async () => ({ rows }), fetchFeed: async () => ({ entries: [] })
  })
  const c = () => out.current
  const node = c().document.nodes.find((n) => n.id === id)
  check('nothing open at first', c().popup === null && c().openRowFor(node) === null)
  await act(async () => { await c().openEditor(node, rows[1]) })
  check('the row\'s own screen opens, marked as beside the list', c().popup && c().popup.side === true && c().popup.screenId === 'task_view' && c().popup.document && c().popup.document.id === 'task_view', JSON.stringify(c().popup && { side: c().popup.side, err: c().popup.error }))
  check('which row is open, for the list to mark', c().openRowFor(node) === 't2')
  check('another list is not marked', c().openRowFor({ id: 'other' }) === null)
  await act(async () => { await c().openEditor(node, rows[0]) })
  check('another row: it switches', c().openRowFor(node) === 't1')
  await act(async () => { c().closeEditor() })
  check('closed: nothing open', c().popup === null && c().openRowFor(node) === null)
  const popupDoc = tasks({ openIn: 'popup' })
  await unmount()
  const again = await mount({ document: popupDoc.doc, record: { id: 'p1' }, screens: { task_view: view }, fetchRows: async () => ({ rows }), fetchFeed: async () => ({ entries: [] }) })
  await act(async () => { await again.out.current.openEditor(again.out.current.document.nodes[0], rows[0]) })
  check('a popup list\'s popup is not "side"', again.out.current.popup && again.out.current.popup.side === false && again.out.current.openRowFor(again.out.current.document.nodes[0]) === null)
  await again.unmount()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
