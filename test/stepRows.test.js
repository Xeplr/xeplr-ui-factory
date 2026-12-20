// A steps hover box answered as several rows (an order's trips): stepRowsOf.
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { stepRowsOf } from '../src/listRows.js'
const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }
check('one journey: not rows', stepRowsOf([{ label: 'Placed', done: true }]) === null)
const rows = stepRowsOf([{ label: 'Trip 1 · To the customer', steps: [{ label: 'Placed', done: true }] }, { label: 'Trip 2', sub: 'Returned', steps: [{ label: 'AWB given' }] }, { label: 'Empty', steps: [] }])
check('rows: each a label and its steps, empty ones left out', rows.length === 2 && rows[1].sub === 'Returned' && rows[0].steps.length === 1)
check('nothing: not rows', stepRowsOf([]) === null)
const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
