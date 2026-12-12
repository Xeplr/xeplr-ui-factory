// A TABLE OF ROWS in an email (email.js `rows` block): what it refuses, the
// marker emailHtml leaves, the table fillEmail draws from the sender's rows
// (after the {{values}}, so a row's text is never read as a value or markup),
// the text version, "and N more", the empty sentence, and emailValues naming
// the list it needs.
import { createEmail, addBlock, setBlockProps, validateEmail, emailHtml, fillEmail, emailValues, emailWarnings, formatRowValue, setColumnCount, emailRowFiles } from '../src/model.js'

const results = []
const check = (name, cond, extra) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (cond || extra === undefined ? '' : ' — ' + JSON.stringify(extra).slice(0, 300))) }

let d = createEmail({ id: 'overdue', name: 'Overdue invoices', subject: 'Your overdue invoices, {{customer_name}}' })
d = addBlock(d, 'text').doc
d = setBlockProps(d, 'b1', { text: 'Hello {{customer_name}}, these are past due:' })
d = addBlock(d, 'rows').doc
const fresh = validateEmail(d).errors.map((e) => e.path)
check('a new table asks for its rows and its columns', fresh.includes('blocks[1].props.source') && fresh.includes('blocks[1].props.columns'), fresh)
d = setBlockProps(d, 'b2', {
  source: 'invoices', max: 2, empty: 'No overdue invoices — thank you!',
  columns: [{ key: 'invoice_no', label: 'Invoice' }, { key: 'due', label: 'Due', format: 'date' }, { key: 'amount', label: 'Amount', format: 'decimal' }]
})
check('set up: valid', validateEmail(d).ok, validateEmail(d).errors)
check('a column format it does not know is refused', validateEmail(setBlockProps(d, 'b2', { columns: [{ key: 'x', format: 'money' }] })).errors.some((e) => /format/.test(e.path)))
check('more than 200 rows shown is refused', validateEmail(setBlockProps(d, 'b2', { max: 500 })).errors.some((e) => /max/.test(e.path)))
check('emailValues names the list the table needs, beside the {{values}}', emailValues(d).join() === 'customer_name,invoices')

const made = emailHtml(d)
check('the HTML a template keeps holds a marker, not rows', /<!--xeplr-rows:/.test(made.html) && !/INV-1/.test(made.html))

const rows = [
  { invoice_no: 'INV-1042', due: '2026-11-02', amount: 48200 },
  { invoice_no: '<b>INV-1057</b>', due: '2026-11-09', amount: '12750.5' },
  { invoice_no: '{{customer_name}}', due: 'soon', amount: 'n/a' }
]
const copy = fillEmail(made, { customer_name: 'Asha', invoices: rows })
check('filled: the table, headings first, each cell formatted', /<th[^>]*>Invoice<\/th>/.test(copy.html) && copy.html.includes('INV-1042') && copy.html.includes('2 Nov 2026') && copy.html.includes('48,200.00'))
check('a row\'s text is escaped, never markup', copy.html.includes('&lt;b&gt;INV-1057&lt;/b&gt;') && !copy.html.includes('<b>INV-1057'))
check('at most 2 shown, the rest counted', !copy.html.includes('soon') && copy.html.includes('and 1 more'))
check('the marker is gone from the copy', !/xeplr-rows/.test(copy.html) && !/xeplr-rows/.test(copy.text))
check('the copy is still email-safe HTML', emailWarnings(copy.html).length === 0, emailWarnings(copy.html))
check('a value in the subject is filled as before', copy.subject === 'Your overdue invoices, Asha')
const all = fillEmail(emailHtml(setBlockProps(d, 'b2', { max: 10 })), { customer_name: 'Asha', invoices: rows })
check('a row holding {{customer_name}} stays that text: rows go in after the values', all.html.includes('{{customer_name}}') && !all.html.includes('<td align="left" style="padding:8px 10px;text-align:left;border-bottom:1px solid #eef0f3;color:#1f2937">Asha'))
check('the text version: a line per row, the columns joined', /Invoice · Due · Amount\nINV-1042 · 2 Nov 2026 · 48,200.00/.test(copy.text), copy.text)
const none = fillEmail(made, { customer_name: 'Asha', invoices: [] })
check('no rows: the sentence, not an empty table', none.html.includes('No overdue invoices — thank you!') && !/<th/.test(none.html) && none.text.includes('No overdue invoices'))
check('rows not given at all: the sentence too', fillEmail(made, { customer_name: 'Asha' }).html.includes('No overdue invoices'))

const draft = emailHtml(d, { draft: true })
check('the designer\'s draft: the headings with stand-in rows, saying where the rows come from', /<th[^>]*>Due<\/th>/.test(draft.html) && draft.html.includes('rows from invoices') && !/xeplr-rows/.test(draft.html))

let cols = addBlock(createEmail({ id: 'c', name: 'c', subject: 's' }), 'columns').doc
cols = setColumnCount(cols, 'b1', 2)
cols = addBlock(cols, 'rows', { into: { id: 'b1', column: 0 } }).doc
const inner = cols.blocks[0].props.columns[0].blocks[0]
cols = setBlockProps(cols, inner.id, { source: 'lines', columns: [{ key: 'a' }] })
check('a table inside columns: its list named too', emailValues(cols).includes('lines'))

check('formats: numbers grouped, decimals two places, dates short, text as is',
  formatRowValue(1234567, 'number') === '1,234,567' && formatRowValue('12.5', 'decimal') === '12.50' &&
  formatRowValue('2026-12-03', 'date') === '3 Dec 2026' && formatRowValue('abc', 'number') === 'abc' && formatRowValue(null, 'text') === '')

// THE REST, ATTACHED: past "Show at most", the whole list as a file the sender writes.
const attaching = setBlockProps(d, 'b2', { rest: 'xlsx' })
check('a "rest" it does not know is refused', validateEmail(setBlockProps(d, 'b2', { rest: 'pdf' })).errors.some((e) => /rest/.test(e.path)))
const files = emailRowFiles(attaching, { customer_name: 'Asha', invoices: rows })
check('rows past the limit: one file, the whole list, the table\'s columns', files.length === 1 && files[0].filename === 'invoices.xlsx' && files[0].format === 'xlsx' && files[0].rows.length === 3 && files[0].columns.map((c) => c.label).join() === 'Invoice,Due,Amount')
check('…and the copy says so', fillEmail(emailHtml(attaching), { customer_name: 'Asha', invoices: rows }).html.includes('and 1 more — the full list is attached'))
check('within the limit, or counted only: no file', emailRowFiles(setBlockProps(attaching, 'b2', { max: 10 }), { invoices: rows }).length === 0 && emailRowFiles(d, { invoices: rows }).length === 0)
check('CSV as asked', emailRowFiles(setBlockProps(d, 'b2', { rest: 'csv' }), { invoices: rows })[0].filename === 'invoices.csv')

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
