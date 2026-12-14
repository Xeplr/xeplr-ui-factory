// A STEP THAT OPENS A RECORD — a case's: a complaint going through its 8D.
//
// The engine hands such a step `given.recordId`. The runner reads that record
// (fresh, at every step) and the screen edits it; the designer keeps the
// step's `opensRecord` through every load and save.
//
// Plain script: prints its checks, exits non-zero on failure.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { createFlowsApi, asFlow } from '../src/flows.js'
import { useFlowRun } from '../src/useFlowRun.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true
const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail !== undefined ? ' — ' + JSON.stringify(detail) : '')) }

function Probe({ props, out }) { out.current = useFlowRun(props); return null }
async function mount(props) {
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}
const SCREEN = { kind: 'xeplr-screen', version: 1, id: 'complaint_edit', name: 'Complaint', units: 'fraction', aspect: 1, width: 800, nodes: [] }
const loadScreen = async () => SCREEN
const atD0 = { runId: 'r1', status: 'waiting', stepKey: 'd0', screen: 'complaint_edit', values: {}, given: { recordId: 'c7' }, previous: {} }

console.log('\nthe designer keeps who, by when, and when it is done')
{
  const settings = {
    assign: { who: [{ kind: 'role', value: 'Controller', scope: 'plant' }], mode: 'any' },
    leadTime: { after: 15, unit: 'days' },
    reminders: { from: 'due', remind: [{ after: 1, unit: 'days' }], repeat: { every: 3, unit: 'days' } },
    doneWhen: 'pcaComplete',
    needs: ['d8']
  }
  const flow = asFlow({ key: 'cms-8d', name: '8D', status: 'draft', steps: [
    { stepKey: 'pca', label: 'PCA', screen: 'complaint_edit', transitions: [], ...settings },
    { stepKey: 'd1', label: 'D1', screen: 'complaint_edit', transitions: [], needs: [], doneWhen: null }
  ] })
  check('read from the server, every one', JSON.stringify(flow.steps[0].assign) === JSON.stringify(settings.assign) &&
    flow.steps[0].leadTime.after === 15 && flow.steps[0].reminders.repeat.every === 3 && flow.steps[0].doneWhen === 'pcaComplete' && flow.steps[0].needs[0] === 'd8', flow.steps[0])
  check('...an empty one is left out', !('needs' in flow.steps[1]) && !('doneWhen' in flow.steps[1]), flow.steps[1])
  let sent = null
  const api = createFlowsApi({ fetch: async (url, o) => { if (o.method === 'PUT') sent = JSON.parse(o.body); return { key: 'cms-8d', steps: sent ? sent.steps : [] } } })
  await api.saveFlow(flow)
  check('sent back on save, so a designer that does not show them yet does not drop them',
    JSON.stringify(sent.steps[0].assign) === JSON.stringify(settings.assign) && sent.steps[0].leadTime.unit === 'days' &&
    sent.steps[0].reminders.from === 'due' && sent.steps[0].doneWhen === 'pcaComplete' && sent.steps[0].needs[0] === 'd8', sent.steps[0])
}

console.log('\nthe designer keeps a step\'s opensRecord')
{
  const flow = asFlow({ key: 'cms-8d', name: '8D', status: 'draft', steps: [
    { stepKey: 'd0', label: 'D0', screen: 'complaint_edit', transitions: [{ target: 'd1' }], opensRecord: true },
    { stepKey: 'd1', label: 'D1', screen: 'complaint_edit', transitions: [] }
  ] })
  check('read from the server', flow.steps[0].opensRecord === true)
  check('...and a step without it has none', !('opensRecord' in flow.steps[1]))

  let sent = null
  const api = createFlowsApi({ fetch: async (url, o) => { if (o.method === 'PUT') sent = JSON.parse(o.body); return { key: 'cms-8d', steps: sent ? sent.steps : [] } } })
  const saved = await api.saveFlow(flow)
  check('sent back on save, so the step goes on opening the record', sent.steps[0].opensRecord === true && sent.steps[1].opensRecord === false, sent.steps)
  check('...and still there in what the save answers', saved.steps[0].opensRecord === true)
}

console.log('\nthe runner opens the record')
{
  const asked = []
  const m = await mount({ runId: 'r1', loadRun: async () => atD0, loadScreen,
    fetchRecord: async (q) => { asked.push(q); return { id: 'c7', complaintNo: 'PN/57/1234' } } })
  check('it reads the record the step opens, from the step\'s screen', asked.length === 1 && asked[0].screen === 'complaint_edit' && asked[0].id === 'c7', asked)
  check('...with a signal, so leaving can stop it', asked[0] && asked[0].signal instanceof AbortSignal)
  check('the screen gets the record', m.out.current.record && m.out.current.record.complaintNo === 'PN/57/1234')
  check('...and still what the step was given', m.out.current.given.recordId === 'c7')

  // Next: the step after opens the same complaint — read again, since D0 just saved it.
  let n = 0
  const m2 = await mount({ runId: 'r1', loadRun: async () => atD0, loadScreen,
    submitRun: async () => ({ status: 'waiting', stepKey: 'd1', screen: 'complaint_edit', given: { recordId: 'c7' } }),
    fetchRecord: async () => ({ id: 'c7', remarks: 'read ' + (++n) }) })
  await act(async () => { await m2.out.current.submit({}, 'c7') })
  check('moving on reads the record again', m2.out.current.stepKey === 'd1' && m2.out.current.record.remarks === 'read 2', m2.out.current.record)
  await m.unmount(); await m2.unmount()
}

console.log('\nwhat else a step can be')
{
  let called = false
  const plain = await mount({ runId: 'r1', loadScreen, fetchRecord: async () => { called = true; return {} },
    loadRun: async () => ({ ...atD0, given: { orderId: 'o1' } }) })
  check('a step that opens no record reads none', plain.out.current.record === null && !called)
  await plain.unmount()

  const bare = await mount({ runId: 'r1', loadRun: async () => atD0, loadScreen })
  check('without fetchRecord it is the id alone — saving updates that row, never a new one', bare.out.current.record && bare.out.current.record.id === 'c7')
  await bare.unmount()

  const gone = await mount({ runId: 'r1', loadRun: async () => atD0, loadScreen, fetchRecord: async () => null })
  check('a record that is not there says so', /not there any more/.test(gone.out.current.error || ''), gone.out.current.error)
  await gone.unmount()
}

console.log('\nleaving stops the read')
{
  let signal = null
  let release
  const m = await mount({ runId: 'r1', loadRun: async () => atD0, loadScreen,
    fetchRecord: ({ signal: s }) => { signal = s; return new Promise((resolve, reject) => { release = resolve; s.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; reject(e) }) }) } })
  check('the read is still going', signal && !signal.aborted)
  await m.unmount()
  check('leaving aborts it', signal.aborted)
  check('...and that is not an error on the screen', !m.out.current.error)
  release && release(null)
}

console.log('\na step\'s own buttons, and a note')
{
  const buttons = [{ key: 'approve', label: 'Approve' }, { key: 'send_back', label: 'Send back', note: 'required' }]
  const flow = asFlow({ key: 'cms-8d', name: '8D', status: 'draft', steps: [
    { stepKey: 'pca', label: 'PCA', screen: 'complaint_edit', transitions: [], buttons },
    { stepKey: 'd1', label: 'D1', screen: 'complaint_edit', transitions: [], buttons: [] }] })
  check('the designer reads a step\'s buttons, with their notes', flow.steps[0].buttons[1].note === 'required' && !('buttons' in flow.steps[1]), flow.steps)
  let sent = null
  const api = createFlowsApi({ fetch: async (url, o) => { sent = { url, body: JSON.parse(o.body) }; return { key: 'cms-8d', steps: sent.body.steps || [] } } })
  await api.saveFlow(flow)
  check('...and sends them back on save', JSON.stringify(sent.body.steps[0].buttons) === JSON.stringify(buttons), sent.body.steps[0])

  await api.submitRun('r1', { a: 1 }, 'c7', 'send_back', 'Actions miss the outflow cause')
  check('a button with a note sends both', sent.url.endsWith('/flows/runs/r1/submit') && sent.body.action === 'send_back' && sent.body.note === 'Actions miss the outflow cause', sent.body)
  await api.submitRun('r1', { a: 1 }, 'c7', 'approve')
  check('...one without, no note', sent.body.action === 'approve' && !('note' in sent.body), sent.body)
  await api.submitRun('r1', { a: 1 }, 'c7', null, 'stray')
  check('...and no button, no note', !('action' in sent.body) && !('note' in sent.body), sent.body)

  const calls = []
  const m = await mount({ runId: 'r1', loadRun: async () => ({ ...atD0, stepKey: 'pca', buttons }), loadScreen,
    submitRun: async (...args) => { calls.push(args); return { status: 'done' } } })
  check('the runner has the step\'s buttons', m.out.current.buttons && m.out.current.buttons[1].note === 'required', m.out.current.buttons)
  await act(async () => { await m.out.current.submit({}, 'c7', 'send_back', 'Say why') })
  check('...and hands the note to submitRun', calls[0] && calls[0][3] === 'send_back' && calls[0][4] === 'Say why', calls[0])
  await m.unmount()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
