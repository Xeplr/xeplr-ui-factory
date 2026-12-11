// A SUB-TABLE ON A FORM — this notification's lines, a list of ANOTHER table
// on a form that has fields of its own. Its columns are described by the
// screen its rows edit in (a dropdown shows the design's NAME, not its id),
// never by the form it sits on — and a field of the lines' screen with the
// same id as one of the form's own is left out rather than mixed up with it.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { createScreen, addControl, setNodeProperty } from '../src/document.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }

function control(doc, type, props) {
  const added = addControl(doc, type)
  let d = added.document
  for (const [k, v] of Object.entries(props)) d = setNodeProperty(d, added.node.id, 'props.' + k, v)
  return { doc: d, id: added.node.id }
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true
function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

// The lines' own screen: a dropdown on the designs, and a text field whose id
// the notification's form uses too.
let line = createScreen({ id: 'line_edit', name: 'Line', source: 'lines' })
let c = control(line, 'dropdown', { name: 'designId', label: 'Design', data: { source: 'table', table: 'designs' } }); line = c.doc
c = control(line, 'text', { name: 'channel', label: 'Channel' }); line = c.doc

// The notification's form: a field of its own, and the lines below it.
let form = createScreen({ id: 'notification_edit', name: 'Notification', source: 'notifications' })
c = control(form, 'text', { name: 'name', label: 'Name' }); form = c.doc
const formFieldId = c.id
c = control(form, 'list', { source: 'lines', belongsTo: 'notificationId', editScreen: 'line_edit', actions: ['new', 'edit'] }); form = c.doc
const listNode = form.nodes.find((n) => n.id === c.id)

// One of the lines' table dropdowns, and its checkbox, with ids of the form's own.
c = control(line, 'dropdown', { name: 'connectionId', label: 'Bot', data: { source: 'table', table: 'bots' } }); line = c.doc
const clashId = c.id
c = control(line, 'checkbox', { name: 'enabled', label: 'Enabled' }); line = c.doc
const tickId = c.id
c = control(form, 'checkbox', { name: 'enabled', label: 'Enabled' }); form = c.doc
const formTickId = c.id
// The two screens number their controls alike (n1, n2…): give the lines' their
// own ids first, then the two that clash on purpose.
line = { ...line, nodes: line.nodes.map((n) => ({ ...n, id: n.id === clashId ? formFieldId : n.id === tickId ? formTickId : 'line-' + n.id })) }
const designShown = line.nodes.find((n) => n.props.name === 'designId')

const loaded = []
const asked = []
const props = {
  document: form,
  record: { id: 'n1', name: 'Shiprocket updates' },
  loadScreen: async (id) => { loaded.push(id); return id === 'line_edit' ? line : null },
  fetchOptions: async ({ table }) => { asked.push(table); return table === 'designs' ? [{ id: 'd1', name: 'Shipment update' }] : [] },
  fetchRecords: async () => [{ id: 'l1', designId: 'd1', channel: '#shipments' }]
}
const out = { current: null }
await act(async () => { create(createElement(Probe, { props, out })) })
await settle(); await settle()

console.log('a sub-table on a form')
check('its edit screen is loaded as the form shows, though the form has fields', loaded.includes('line_edit'))
const fields = out.current.fieldsFor(listNode)
check('its columns are the lines\' fields, not the notification\'s', fields.some((n) => n.props.name === 'designId') && !fields.some((n) => n.props.name === 'name'))
check('a lines\' table dropdown with the id of one of the form\'s own is left out', !fields.some((n) => n.props.name === 'connectionId'))
check('...but a checkbox with a shared id is kept: it shows Yes / No', fields.some((n) => n.props.name === 'enabled' && n.type === 'checkbox'))
check('...and the clashing table is never asked for', !asked.includes('bots'))
check('the designs\' names are read, for the Design column', asked.includes('designs'))
check('...so the column can show "Shipment update", not d1', (out.current.optionsFor(designShown).items || []).some((o) => o.id === 'd1' && o.name === 'Shipment update'))
check('the form\'s own fields are still its own', out.current.fieldsFor(null).some((n) => n.id === formFieldId))

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
