// No request runs that nobody waits for: every remote.js call hands its
// `signal` to fetch, and the controllers abort the request before when a
// newer one starts, and every one still asking when the screen unmounts.
// Controllers are rendered for real with react-test-renderer.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { createFactoryApi } from '../src/remote.js'
import { createRequestSlots, isAbortError } from '../src/requests.js'
import { createScreen, addControl, setNodeProperty } from '../src/document.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'
import { useFeeds } from '../src/useFeeds.js'
import { useRecordDetails } from '../src/useRecordDetails.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }

console.log('\nrequest slots (model)')
{
  const slots = createRequestSlots()
  const a = slots.start('list')
  const b = slots.start('list')
  const other = slots.start('suggest')
  check('a newer request in a place aborts the one before', a.aborted && !b.aborted)
  check('another place is left alone', !other.aborted)
  slots.finish('list', a)
  check('an old signal finishing does not free the newer one', slots.size === 2)
  slots.finish('list', b)
  check('the answered request leaves its place', slots.size === 1)
  slots.abortAll()
  check('leaving aborts everything still asking', other.aborted && slots.size === 0)
  check('an abort is told apart from an error', isAbortError(Object.assign(new Error('x'), { name: 'AbortError' })) && !isAbortError(new Error('x')) && !isAbortError(null))
}

console.log('\nremote.js hands the signal to every fetch')
for (const kind of ['Response', 'authFetch']) {
  const seen = []
  const doFetch = async (url, init) => {
    seen.push(init)
    const body = { dataArray: [{ document: { id: 's' } }] }
    return kind === 'Response' ? { ok: true, status: 200, json: async () => body } : body
  }
  const files = []
  const api = createFactoryApi({ fetch: doFetch, fetchFile: async (url, init) => { files.push(init); return null } })
  const s = new AbortController().signal
  const o = { signal: s }
  const calls = [
    () => api.listScreens(o), () => api.loadScreen('k', o), () => api.loadDraft('k', o), () => api.saveDraft({ id: 'k' }, o),
    () => api.publish({ id: 'k' }, o), () => api.listTables(o), () => api.listFunctions(o), () => api.deleteScreen('k', o),
    () => api.createEntity({ entity: 'crop', signal: s }),
    () => api.fetchRecords({ screen: 'k', signal: s }), () => api.fetchRecords({ screen: 'k', belongsTo: 'orderId', belongsToId: 1, signal: s }),
    () => api.fetchRecord({ screen: 'k', id: 1, signal: s }), () => api.onSave({}, { id: 1, screen: 'k', signal: s }),
    () => api.onDelete({ id: 1, screen: 'k', signal: s }), () => api.fetchOptions({ table: 't', signal: s }),
    () => api.fetchRows({ screen: 'k', node: 'n', signal: s }), () => api.fetchFeed({ screen: 'k', node: 'n', id: 1, signal: s }),
    () => api.fetchDetails({ screen: 'k', node: 'n', id: 1, signal: s }), () => api.suggest({ screen: 'k', node: 'n', q: 'a', signal: s }),
    () => api.fetchRowDetails({ screen: 'k', node: 'n', column: 'c', id: 1, signal: s }),
    () => api.pressButton({ screen: 'k', button: 'b', id: 1, signal: s }), () => api.buttonOptions({ screen: 'k', button: 'b', id: 1, field: 'f', signal: s }),
    () => api.uploadButtonFile(new Blob(['x']), { screen: 'k', button: 'b', signal: s }), () => api.uploadFile(new Blob(['x']), { screen: 'k', field: 'f', signal: s })
  ]
  for (const c of calls) await c()
  check(`${kind}: all ${calls.length} calls passed the signal`, seen.length === calls.length && seen.every((i) => i.signal === s))
  check(`${kind}: the signal is not sent as a body field`, !String(seen[8].body).includes('signal'))
  seen.length = 0
  await api.listScreens(); await api.fetchRows({ screen: 'k', node: 'n' })
  check(`${kind}: without one, the init has no signal key at all`, seen.every((i) => !('signal' in i)))
  await api.readFile('a/b.jpg', o); await api.readFile('a/b.jpg')
  check(`${kind}: readFile hands it to fetchFile, only when given`, files[0].signal === s && files[1] === undefined)
}

// A fetch that never answers on its own — only an abort ends it.
function pending(seen) {
  return (args) => {
    seen.push(args)
    return new Promise((resolve, reject) => {
      args.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
    })
  }
}
function Probe({ use, props, out }) { out.current = use(props); return null }
async function mount(use, props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { use, props, out })) })
  return {
    out,
    update: async (next) => act(async () => { r.update(createElement(Probe, { use, props: next, out })) }),
    unmount: async () => act(async () => { r.unmount() })
  }
}

console.log('\nuseFeeds')
{
  const seen = []
  const doc = { id: 'order_edit', nodes: [{ id: 'f1', type: 'feed', props: {} }] }
  const m = await mount((p) => useFeeds(p), { doc, recordId: 'o1', fetchFeed: pending(seen) })
  check('the feed asks, with a signal', seen.length === 1 && seen[0].signal && !seen[0].signal.aborted)
  await m.update({ doc, recordId: 'o2', fetchFeed: pending(seen) })
  check('another record: the request before is aborted', seen.length === 2 && seen[0].signal.aborted && !seen[1].signal.aborted)
  await m.unmount()
  check('unmount aborts the one still asking', seen[1].signal.aborted)
}

console.log('\nuseRecordDetails')
{
  const seen = []
  const doc = { id: 'order_edit', nodes: [{ id: 'd1', type: 'details', props: {} }] }
  const fetchDetails = (args) => (args.more ? pending(seen)(args) : (seen.push(args), Promise.resolve({ sections: [], more: true })))
  const m = await mount((p) => useRecordDetails(p), { doc, recordId: 'o1', fetchDetails })
  check('the panel asks, with a signal', seen.length === 1 && seen[0].signal)
  await m.update({ doc, recordId: 'o2', fetchDetails })
  check('another record: the request before is aborted', seen[0].signal.aborted && !seen[1].signal.aborted)
  const node = doc.nodes[0]
  let first, second
  await act(async () => { first = m.out.current.detailsFor(node).showMore() })
  await act(async () => { second = m.out.current.detailsFor(node).showMore() })
  const more = seen.filter((a) => a.more)
  check('"More" asked again aborts the one before', more.length === 2 && more[0].signal.aborted && !more[1].signal.aborted)
  await first
  check('an aborted "More" shows no error', !(m.out.current.detailsFor(node).more || {}).error)
  await m.unmount()
  check('unmount aborts everything still asking', more[1].signal.aborted && seen[1].signal.aborted)
  await second
}

console.log('\nuseFactoryScreen')
{
  const added = addControl(createScreen({ id: 'orders_board', name: 'Orders' }), 'list')
  const doc = setNodeProperty(setNodeProperty(added.document, added.node.id, 'props.rowsFrom', 'orderList'), added.node.id, 'props.actions', [])
  const rows = []
  const sugg = []
  const fetchRows = pending(rows)
  const base = { document: doc, fetchRows, suggest: pending(sugg), fetchRowDetails: pending(sugg), buttonOptions: pending(sugg) }
  const m = await mount((p) => useFactoryScreen(p), base)
  check('a function-fed list asks, with a signal', rows.length === 1 && rows[0].signal && !rows[0].signal.aborted)
  await m.update({ ...base, reloadKey: 'again' })
  check('asking again aborts the request before', rows.length === 2 && rows[0].signal.aborted && !rows[1].signal.aborted)

  const node = doc.nodes[0]
  const ask = m.out.current.suggestFor({ id: 'n1', props: {} })
  const a = ask('ga').catch((e) => e); const b = ask('ga1').catch((e) => e)
  check('typing on: the suggestion before is aborted', sugg.length === 2 && sugg[0].signal.aborted && !sugg[1].signal.aborted)
  const aErr = await a
  check('the aborted suggestion rejects as an abort, not an error', isAbortError(aErr))
  const h = sugg.length
  const hover1 = m.out.current.rowDetails(node, { field: 'lastActivityAt' }, 'o1').catch((e) => e); const hover2 = m.out.current.rowDetails(node, { field: 'lastActivityAt' }, 'o2').catch((e) => e)
  check('a hover box asked again aborts the one before', sugg[h].signal.aborted && !sugg[h + 1].signal.aborted)
  const panel = m.out.current.buttonsFor({ id: 'bt', props: { buttons: [] } })
  const opt1 = panel.options({ id: 'b1' }, 'items').catch((e) => e); const opt2 = panel.options({ id: 'b1' }, 'items').catch((e) => e)
  check('a checklist asked again aborts the one before', sugg[h + 2].signal.aborted && !sugg[h + 3].signal.aborted)
  await m.unmount()
  check('unmount aborts the list, the suggestion, the hover box and the checklist still asking',
    rows[1].signal.aborted && sugg[1].signal.aborted && sugg[h + 1].signal.aborted && sugg[h + 3].signal.aborted)
  await Promise.allSettled([b, hover1, hover2, opt1, opt2])
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
