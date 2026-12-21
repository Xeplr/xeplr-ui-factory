// A list's Download (props.download): what a screen may say, the function it
// names, and the file as the server answers it.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { validateDocument, createScreen, addControl, setNodeProperty } from '../src/model.js'
import { nodeFunctions } from '../src/buttons.js'
import { downloadOf, saveDownload, downloadQuery } from '../src/download.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`).join('\n')
function list(props) {
  const added = addControl(createScreen({ id: 'pay', name: 'Pay days' }), 'list')
  let doc = added.document
  Object.entries({ actions: [], ...props }).forEach(([k, v]) => { doc = setNodeProperty(doc, added.node.id, 'props.' + k, v) })
  return doc
}

console.log('what a screen may say')
const ok = list({ rowsFrom: 'payRows', download: { label: 'Download Excel', from: 'salarySheet' } })
check('a Download on a function-fed list', !errs(ok), errs(ok))
check('…its function is one the screen names (listDownload)', nodeFunctions(ok).some((f) => f.event === 'listDownload' && f.name === 'salarySheet'))
check('…not on a table\'s records', /download.*needs "rowsFrom"/.test(errs(list({ download: { from: 'salarySheet' } }))))
check('…a function to write it', /download\.from/.test(errs(list({ rowsFrom: 'payRows', download: { label: 'X' } }))))
check('…nothing else', /remove: format/.test(errs(list({ rowsFrom: 'payRows', download: { from: 'a', format: 'csv' } }))))
check('…words on the button', /download\.label/.test(errs(list({ rowsFrom: 'payRows', download: { from: 'a', label: ' ' } }))))

console.log('the file as answered')
const f = downloadOf({ filename: 'Pay/days: Dec?.xlsx', contentType: 'application/x', base64: Buffer.from('PK!').toString('base64') })
check('bytes from base64', f && f.bytes.length === 3 && f.bytes[0] === 80)
check('…a name that is safe to save', f.filename === 'Pay-days- Dec-.xlsx', f && f.filename)
check('…nothing to save: null', downloadOf({}) === null && downloadOf(null) === null)

console.log('saving it')
let kept = null
await saveDownload(f, async (file) => { kept = file })
check('a phone: through the host\'s saveFile', kept === f)
let threw = null
try { await saveDownload(null) } catch (e) { threw = e.message }
check('nothing to save: says so', /empty/.test(threw || ''))
const clicked = []
globalThis.URL.createObjectURL = () => 'blob:x'
globalThis.URL.revokeObjectURL = () => {}
globalThis.document = { body: { appendChild: () => {} }, createElement: () => ({ click() { clicked.push(this.download) }, remove() {} }) }
await saveDownload(f)
check('the web: a link clicked, with the file\'s name', clicked[0] === 'Pay-days- Dec-.xlsx')
delete globalThis.document
threw = null
try { await saveDownload(f) } catch (e) { threw = e.message }
check('…no page to save it in: says so', /cannot save/.test(threw || ''))

console.log('what it asks for')
const node = { id: 'list', props: { pick: [{ key: 'month' }], kpis: [{ key: 'late' }] } }
const asked = downloadQuery({ id: 'pay' }, node, { q: 'asha', filter: 'late', pick: 'month:2026-12', kpi: 'late', range: { from: '2026-12-01', to: '' } })
check('the list\'s own query', asked.screen === 'pay' && asked.node === 'list' && asked.q === 'asha' && asked.filter === 'late' && asked.pick === 'month:2026-12' && asked.kpi === 'late' && asked.from === '2026-12-01' && asked.to === undefined)
const bare = downloadQuery({ id: 'pay' }, { id: 'l', props: {} }, { pick: 'x', kpi: 'nope' })
check('…no dropdown or card it does not have', bare.pick === undefined && bare.kpi === undefined && bare.filter === undefined)

const failed = results.filter(([, ok2]) => !ok2)
console.log(failed.length ? `\n${failed.length} FAILED` : `\nall ${results.length} passed`)
process.exit(failed.length ? 1 : 0)
