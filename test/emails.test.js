// The email templates client (createEmailApi): what each call asks the
// server, with both kinds of fetch a host hands in, and that every call passes
// its signal. The page over it (EmailDesignerPage) is clicked through in a
// browser by test/emailBuilder.check.js.
import { createEmailApi } from '../src/emails.js'
import { createEmail } from '../src/email.js'

const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }
const rejects = async (p, re) => { try { await p; return false } catch (e) { return re.test(e.message) ? e : false } }

// A window.fetch stand-in answering like the @xeplr/email routes do.
function server(replies) {
  const seen = []
  const fetch = async (url, init = {}) => {
    seen.push({ url, method: init.method, body: init.body ? JSON.parse(init.body) : undefined, signal: init.signal })
    const r = replies(url, init)
    return { ok: r.status < 400, status: r.status, json: async () => r.body }
  }
  return { fetch, seen }
}

console.log('\ncreateEmailApi')
{
  const doc = createEmail({ id: 'e', name: 'Welcome', subject: 'Hi' })
  const s = server((url, init) => {
    if (url === '/api/workflow/email-templates') return { status: 200, body: { dataArray: [{ id: '1', name: 'Welcome', designed: true }] } }
    if (url === '/api/workflow/email-templates/Win%20back') return { status: 404, body: { message: 'No template named "Win back".' } }
    if (url === '/api/workflow/email-templates/Welcome') return { status: 200, body: { dataArray: [{ id: '1', name: 'Welcome', document: doc }] } }
    if (url.endsWith('/save') && init.body && JSON.parse(init.body).document.subject === '') return { status: 400, body: { message: 'The email cannot be saved', code: 'EMAIL_TEMPLATE_INVALID', errors: [{ path: 'subject', message: 'is required' }] } }
    if (url.endsWith('/save')) return { status: 200, body: { updatedIds: ['9'], warnings: [] } }
    if (url.endsWith('/Welcome/sends')) return { status: 200, body: { dataArray: [{ sent: 3, opened: 1, clicked: 1, unsubscribed: 0 }] } }
    return { status: 500, body: {} }
  })
  const api = createEmailApi({ fetch: s.fetch, base: '/api/workflow' })
  check('the list', (await api.listEmails())[0].name === 'Welcome')
  check('one by name, with its design', (await api.loadEmail('Welcome')).document.kind === 'xeplr-email')
  check('a name with no template is null, not an error', (await api.loadEmail('Win back')) === null)
  const saved = await api.saveEmail({ name: 'Welcome', document: doc })
  check('save posts the design and answers its id', saved.id === '9' && s.seen.at(-1).method === 'POST' && s.seen.at(-1).body.document.kind === 'xeplr-email')
  const refused = await rejects(api.saveEmail({ name: 'Welcome', document: { ...doc, subject: '' } }), /cannot be saved/)
  check('a refused design brings the designer\'s errors', refused && refused.errors[0].path === 'subject' && refused.code === 'EMAIL_TEMPLATE_INVALID')
  check('totals', (await api.emailTotals('Welcome')).sent === 3)
  const stop = new AbortController()
  s.seen.length = 0
  await api.listEmails({ signal: stop.signal }); await api.loadEmail('Welcome', { signal: stop.signal })
  await api.saveEmail({ name: 'Welcome', document: doc }, { signal: stop.signal }); await api.emailTotals('Welcome', { signal: stop.signal })
  check('every call passes its signal', s.seen.length === 4 && s.seen.every((x) => x.signal === stop.signal))
  // authFetch hands back the parsed body, and throws { status, body } on an error.
  const auth = createEmailApi({ base: '/x', fetch: async (url) => { if (url.endsWith('/Nope')) { const e = new Error('404'); e.status = 404; e.body = {}; throw e } return { dataArray: [{ name: 'A' }] } } })
  check('authFetch: the parsed body', (await auth.listEmails())[0].name === 'A')
  check('authFetch: a 404 is null too', (await auth.loadEmail('Nope')) === null)
  check('no fetch, no client', await rejects((async () => createEmailApi({}))(), /pass \{ fetch \}/))
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
