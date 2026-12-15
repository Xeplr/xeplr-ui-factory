// A READ-ONLY screen (FactoryScreen / NativeScreen `readOnly`): how a value
// reads as words (readText), and that the controller changes nothing — no
// typing, no Save, no delete, no "＋ New". What the browser draws (words under
// labels, no Save or buttons, a row beside the list read-only too, its comment
// box and card buttons still working) is test/readOnly.check.js.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { readText, readEmpty, READ_EMPTY, READ_AS_TEXT, validateDocument } from '../src/model.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'
import { projectEdit, taskEdit, commentEdit } from '../dev/readDocs.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const node = (id) => projectEdit.nodes.find((n) => n.id === id)

console.log('how a value reads')
{
  check('text as it is', readText(node('name'), 'Mehta house') === 'Mehta house')
  check('a dropdown by its name', readText(node('stage'), 'active') === 'Active')
  check('a date as a date', readText(node('startedOn'), '2026-12-01') === '1 Dec 2026', readText(node('startedOn'), '2026-12-01'))
  check('a box: Yes, and No when empty', readText(node('urgent'), true) === 'Yes' && readText(node('urgent'), undefined) === 'No')
  check('nothing reads as a dash', readText(node('notes'), '') === READ_EMPTY && readText(node('notes'), null) === READ_EMPTY && READ_EMPTY === '—')
  check('a number keeps its zero', readText({ type: 'number', props: {} }, 0) === '0')
  check('chips are joined', readText({ type: 'autocomplete', props: {} }, [{ value: 'a', label: 'Ops' }, { value: 'b', label: 'Site' }]) === 'Ops, Site')
  check('a table dropdown by the loaded options', readText({ type: 'dropdown', props: {} }, 'c1', [{ id: 'c1', name: 'Mehta family' }]) === 'Mehta family')
  check('an empty field is left out; a box, a zero and a value stay', readEmpty(node('notes'), '') && readEmpty(node('notes'), null) && readEmpty(node('brief'), []) && readEmpty(node('brief'), '')
    && !readEmpty(node('urgent'), undefined) && !readEmpty({ type: 'number', props: {} }, 0) && !readEmpty(node('name'), 'x') && !readEmpty({ type: 'list', props: {} }, undefined))
  check('files and tables are not drawn as words', !READ_AS_TEXT.includes('file') && !READ_AS_TEXT.includes('table'))
  check('the dev screens are valid', [projectEdit, taskEdit, commentEdit].every((d) => validateDocument(d).ok))
}

function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
async function mount(props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}

console.log('\nthe controller changes nothing')
{
  const saves = []
  const deletes = []
  const base = {
    document: projectEdit, record: { id: 'p1', name: 'Mehta house', stage: 'active' },
    onSave: async (v) => { saves.push(v); return { id: 'p1', ...v } },
    onDelete: async (x) => { deletes.push(x) },
    fetchRows: async () => ({ rows: [] }),
    screens: { task_edit: { ...taskEdit, nodes: taskEdit.nodes.map((n) => (n.id === 'status' ? { ...n, props: { ...n.props, addNew: 'task_edit' } } : n)) } }
  }
  const m = await mount({ ...base, readOnly: true })
  const ctrl = () => m.out.current
  check('it says it is read-only', ctrl().readOnly === true)
  await act(async () => { ctrl().setValue(node('name'), 'Changed') })
  check('typing changes nothing', ctrl().values.name === 'Mehta house', ctrl().values.name)
  let saved
  await act(async () => { saved = await ctrl().save() })
  check('Save sends nothing and says why', saved && saved.ok === false && saved.readOnly === true && saves.length === 0)
  check('nothing can be deleted', ctrl().canDelete === false)
  let refused = null
  await act(async () => { try { await ctrl().deleteRecord(node('tasks'), { id: 't1' }) } catch (e) { refused = e.message } })
  check('...not even if asked', refused === 'This screen is read-only' && deletes.length === 0, refused)
  check('no "＋ New…" in a choice', ctrl().addNewFor({ type: 'dropdown', props: { addNew: 'task_edit' } }).length === 0)
  await m.unmount()

  const e = await mount(base)
  check('without readOnly it is editable', e.out.current.readOnly === false && e.out.current.canDelete === true)
  await act(async () => { e.out.current.setValue(node('name'), 'Changed') })
  check('...and typing changes the value', e.out.current.values.name === 'Changed')
  await e.unmount()
}

const failed = results.filter(([, ok]) => !ok).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
