// A "cells" column: a strip of boxes (a month's days), each pressing the row's
// "run" entry with its key — what a screen may say, and what a value draws.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { validateDocument, createScreen, addControl, setNodeProperty } from '../src/model.js'
import { cellsOf, cellButtonOf } from '../src/listRows.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`).join('\n')

const MARK = { label: 'Mark a day…', action: 'run', id: 'mark', run: 'markAttendance', ask: { title: 'Mark', fields: [{ name: 'day', label: 'Day', type: 'date', required: true }] } }
function list(props) {
  const added = addControl(createScreen({ id: 'attendance', name: 'Attendance', source: 'staff_members' }), 'list')
  let doc = added.document
  Object.entries({ actions: [], rowsFrom: 'attendanceRows', rowMenu: [MARK], ...props }).forEach(([k, v]) => { doc = setNodeProperty(doc, added.node.id, 'props.' + k, v) })
  return doc
}
const col = (extra) => [{ field: 'name', label: 'Person' }, { field: 'days', label: 'Days', display: 'cells', cellRun: 'mark', cellValue: 'day', ...extra }]

console.log('what a screen may say')
check('a cells column pressing a run entry', !errs(list({ columns: col() })), errs(list({ columns: col() })))
check('…a run entry of the list', /cellRun: must be the id of a "run" entry/.test(errs(list({ columns: col({ cellRun: 'nope' }) }))))
check('…its key in one of that entry\'s ask fields', /cellValue: must be one of that entry's ask fields \(day\)/.test(errs(list({ columns: col({ cellValue: 'when' }) }))))
check('…only on a cells column', /set display to "cells"/.test(errs(list({ columns: [{ field: 'name', label: 'Person' }, { field: 'days', label: 'Days', cellRun: 'mark', cellValue: 'day' }] }))))
check('a cells column with nothing to press: drawn only', !errs(list({ columns: [{ field: 'name', label: 'Person' }, { field: 'days', label: 'Days', display: 'cells' }] })))

console.log('what a value draws')
const cells = cellsOf([{ key: '2026-12-01', label: 1, text: 'L', tone: 'warning', title: 'Tue 1 Dec' }, { key: '', label: 'x' }, null, { key: '2026-12-06', label: 6, disabled: 1, tone: 'nope' }])
check('cells with a key, as text', cells.length === 2 && cells[0].label === '1' && cells[0].text === 'L' && cells[0].tone === 'warning')
check('…an unknown tone: none; disabled is true or false', cells[1].tone === '' && cells[1].disabled === true && cells[1].text === '')
check('…not a list: nothing', cellsOf('x').length === 0)
check('…at most 62', cellsOf(Array.from({ length: 80 }, (_, i) => ({ key: String(i) }))).length === 62)
const b = cellButtonOf({ rowMenu: [MARK] }, col()[1])
check('the button a cell presses: the run entry', b && b.id === 'mark' && b.action === 'markAttendance')
check('…none for another column', cellButtonOf({ rowMenu: [MARK] }, col()[0]) === null)

const failed = results.filter(([, ok]) => !ok)
console.log(failed.length ? `\n${failed.length} FAILED` : `\nall ${results.length} passed`)
process.exit(failed.length ? 1 : 0)
