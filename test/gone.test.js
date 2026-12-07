// A RECORD THAT IS NO LONGER THERE (gone.js) — a 404 from the server is a
// record deleted since the list was drawn; anything else is an ordinary error.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { isGone, GONE_TEXT } from '../src/gone.js'
import { createScreen, addControl, setNodeProperty } from '../src/document.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const err = (status, message) => Object.assign(new Error(message || 'x'), { status })

console.log('a record that is no longer there')
check('the server\'s 404 for a record: gone', isGone(err(404, 'No movements record "1043d"')))
check('...a status sent as text: the same', isGone(err('404', 'No movements record "1"')))
check('a screen nobody published (404 too): not a record gone', !isGone(err(404, 'Screen "x" is not published')))
check('refused, conflict, server down: ordinary errors', [403, 409, 500, 0].every((s) => !isGone(err(s))))
check('no status, or nothing at all: not gone', !isGone(new Error('Network')) && !isGone(null) && !isGone(undefined))
check('what the person is told says it is gone and the list was read again', /no longer exists/.test(GONE_TEXT) && /refreshed/.test(GONE_TEXT))

console.log('\non a screen: the row leaves the list, the popup says so or closes')
{
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  function Probe({ props, out }) { out.current = useFactoryScreen(props); return null }
  const out = { current: null }
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

  // The Movements list, opening a movement's view (it has buttons) in a popup.
  let list = addControl(createScreen({ id: 'movement_list', name: 'Movements', source: 'movements' }), 'list')
  let doc = list.document
  for (const [k, v] of [['rowsFrom', 'movementList'], ['actions', []], ['editScreen', 'movement_view'], ['openIn', 'popup']]) doc = setNodeProperty(doc, list.node.id, 'props.' + k, v)
  const node = doc.nodes.find((n) => n.id === list.node.id)
  const viewAdded = addControl(createScreen({ id: 'movement_view', name: 'Movement', source: 'movements' }), 'buttons')
  const view = setNodeProperty(viewAdded.document, viewAdded.node.id, 'props.buttons', [{ id: 'del', label: 'Delete', action: 'deleteMovement' }])

  let asked = 0
  let have = true
  const fetchRows = async () => { asked++; return { rows: have ? [{ id: 'm1' }] : [] } }
  const fetchRecord = async ({ id }) => { if (!have) throw err(404, 'No movements record "' + id + '"'); return { id, status: 'open' } }
  const pressButton = async () => { if (!have) throw err(404, 'No movements record "m1"'); have = false; return { message: 'Deleted' } }
  const props = { document: doc, fetchRows, fetchRecord, pressButton, screens: { movement_view: view } }
  await act(async () => { create(createElement(Probe, { props, out })) })
  await settle()

  // 1. Opened, but deleted meanwhile.
  have = false
  let before = asked
  await act(async () => { await out.current.openEditor(node, { id: 'm1' }) })
  await settle()
  check('opening a row gone since: the popup says it no longer exists', out.current.popup && out.current.popup.error === GONE_TEXT)
  check('...and the list is read again', asked > before)
  await act(async () => { out.current.closeEditor() })
  await settle()

  // 2. A button pressed on a row gone since (the row's ⋯).
  before = asked
  const panel = out.current.rowButtonsFor(node, { id: 'm1' })
  let ok
  await act(async () => { ok = await panel.press({ id: 'del', label: 'Delete' }) })
  await settle()
  check('a button on a row gone since: says so, and the list is read again', ok === false && out.current.rowButtonsFor(node, { id: 'm1' }).note.text === GONE_TEXT && asked > before)

  // 3. Delete pressed in the popup: the record is gone after it — the popup closes.
  have = true
  await act(async () => { await out.current.openEditor(node, { id: 'm1' }) })
  await settle()
  check('the record opens while it is there', out.current.popup && out.current.popup.record && out.current.popup.record.id === 'm1')
  have = false
  await act(async () => { out.current.popupPressed({ message: 'Deleted' }) })
  await settle()
  check('a press that removed it: the popup closes', out.current.popup === null)

}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
