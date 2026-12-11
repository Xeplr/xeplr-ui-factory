// The Slack designs client (createSlackApi): what each call asks the host,
// with both kinds of fetch a host hands in, that every call passes its signal,
// and the channels as the designer's test targets. The page over it
// (SlackDesignerPage) is clicked through in a browser by the Slack notifier's
// own check.
import { createSlackApi, testTargetsOf } from '../src/slacks.js'
import { createSlack } from '../src/slack.js'

const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }
const rejects = async (p, re) => { try { await p; return false } catch (e) { return re.test(e.message) ? e : false } }

function server(replies) {
  const seen = []
  const fetch = async (url, init = {}) => {
    seen.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined, signal: init.signal })
    const r = replies(url, init)
    return { ok: r.status < 400, status: r.status, json: async () => r.body }
  }
  return { fetch, seen }
}

console.log('\ncreateSlackApi')
{
  const doc = createSlack({ id: 'm', name: 'Shipment update' })
  const s = server((url, init) => {
    if (url === '/api/slack/designs/d1' && init.method === 'GET') return { status: 200, body: { id: 'd1', name: 'Shipment update', document: doc } }
    if (url === '/api/slack/designs/gone') return { status: 404, body: { message: 'No such design' } }
    if (url === '/api/slack/designs' && init.method === 'POST') return { status: 200, body: { id: 'd2', name: 'New', document: doc } }
    if (url === '/api/slack/designs/d1' && init.method === 'PUT') {
      if (!JSON.parse(init.body).document.name) return { status: 400, body: { message: 'Give the design a name', field: 'name', errors: [{ path: 'name', message: 'is required' }] } }
      return { status: 200, body: { id: 'd1', name: 'Shipment update', document: doc } }
    }
    if (url === '/api/slack/calls') return { status: 200, body: { samples: [{ id: 'c1', label: 'Shiprocket · 2026-12-11 10:00', payload: { order_id: 'GA1' } }] } }
    if (url === '/api/slack/channels') return { status: 200, body: { channels: [{ name: 'ops', channelId: 'C2', connectionId: 'k1', connectionLabel: 'Acme' }], problems: [] } }
    if (url === '/api/slack/test') return { status: 200, body: { ok: true, channel: 'C2', ts: '1.2' } }
    return { status: 500, body: {} }
  })
  const api = createSlackApi({ fetch: s.fetch, base: '/api/slack' })
  check('one design, with its document', (await api.loadDesign('d1')).document.kind === 'xeplr-slack')
  check('a design that is gone is null, not an error', (await api.loadDesign('gone')) === null)
  check('no id: a new design is POSTed', (await api.saveDesign({ document: doc })).id === 'd2' && s.seen.at(-1).method === 'POST')
  check('an id: PUT to it', (await api.saveDesign({ id: 'd1', document: doc })).id === 'd1' && s.seen.at(-1).method === 'PUT')
  const refused = await rejects(api.saveDesign({ id: 'd1', document: { ...doc, name: '' } }), /Give the design a name/)
  check('a refusal brings its field and errors', refused && refused.field === 'name' && refused.errors[0].path === 'name' && refused.status === 400)
  check('samples: what senders posted', (await api.samples())[0].payload.order_id === 'GA1')
  check('channels', (await api.channels()).channels[0].channelId === 'C2')
  await api.sendTest({ document: doc, payload: { a: 1 }, connectionId: 'k1', channelId: 'C2' })
  check('a test names the bot and the channel', JSON.stringify(s.seen.at(-1).body) === JSON.stringify({ document: doc, payload: { a: 1 }, connectionId: 'k1', channelId: 'C2' }))
  const stop = new AbortController()
  s.seen.length = 0
  const o = { signal: stop.signal }
  await api.loadDesign('d1', o); await api.saveDesign({ document: doc }, o); await api.samples(o); await api.channels(o)
  await api.sendTest({ document: doc, payload: {}, connectionId: 'k1', channelId: 'C2' }, o)
  check('every call passes its signal', s.seen.length === 5 && s.seen.every((x) => x.signal === stop.signal))
  const auth = createSlackApi({ base: '/x', fetch: async (url) => { if (url.endsWith('/gone')) { const e = new Error('404'); e.status = 404; e.body = {}; throw e } return { samples: [{ id: 'a' }] } } })
  check('authFetch: the parsed body', (await auth.samples())[0].id === 'a')
  check('authFetch: a 404 is null too', (await auth.loadDesign('gone')) === null)
  check('no fetch, no client', await rejects((async () => createSlackApi({}))(), /pass \{ fetch \}/))
}

console.log('\ntestTargetsOf')
{
  const t = testTargetsOf([{ name: 'ops', channelId: 'C2', connectionId: 'k1', connectionLabel: 'Acme' }, { name: 'x', channelId: 'C9', connectionId: 'k2' }])
  check('one per bot and channel, named for both', t[0].id === 'k1:C2' && t[0].label === '#ops · Acme' && t[0].connectionId === 'k1' && t[0].channelId === 'C2')
  check('a bot with no name: just the channel', t[1].label === '#x')
  check('nothing: none', testTargetsOf(undefined).length === 0)
  const w = testTargetsOf([{ name: 'Ops alerts', channelId: '', connectionId: 'k3', connectionLabel: 'Ops alerts', viaWebhook: true }])
  check('a webhook: one choice, named by its connection, no #', w[0].label === 'Ops alerts (webhook)' && w[0].id === 'k3:' && w[0].channelId === '')
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
