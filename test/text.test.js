// The text document (text.js): what it refuses, the words it makes for what a
// sender posted (Slack's formats and time zones, nothing escaped), the values
// a sample offers — and its designer's controller (useTextBuilder), rendered
// for real: sample, preview, Save only when valid, a test to the chosen place.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import {
  TEXT_KIND, createText, setTextProperty, validateText, textValues, textSamplePaths, fillText, fillValues
} from '../src/model.js'
import { useTextBuilder } from '../src/useTextBuilder.js'
import { createTextApi } from '../src/slacks.js'

const results = []
const check = (name, cond, extra) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (cond || extra === undefined ? '' : ' — ' + JSON.stringify(extra))) }
const paths = (doc) => validateText(doc).errors.map((e) => e.path)

const posted = {
  order_id: 'SR-1042', current_status: 'delivered', amount: 1234567.5,
  customer: { name: 'Asha <!channel> & Co' },
  updated_at: '2026-12-11 16:05:00', paid_at: '2026-12-11T10:35:00Z',
  items: [{ name: 'Lamp' }]
}
const good = () => createText({ id: 'shipment_update', name: 'Shipment update', text: 'Order {{order_id}} is {{current_status|upper}}.\nAmount ₹{{amount|money}} for {{customer.name}}', sample: posted })

console.log('the document')
check('a new design has the kind and no sample', createText({ id: 'a', name: 'A' }).kind === TEXT_KIND && !('sample' in createText({ id: 'a', name: 'A' })))
check('a good design passes', validateText(good()).ok, validateText(good()).errors)
check('empty words are refused', paths({ ...good(), text: '  ' }).includes('text'))
check('no name is refused', paths({ ...good(), name: '' }).includes('name'))
check('a bad id is refused', paths({ ...good(), id: 'a b' }).includes('id'))
check('another kind is refused', paths({ ...good(), kind: 'xeplr-slack' }).includes('kind'))
check('an unknown format is refused, naming it', validateText({ ...good(), text: '{{amount|euro}}' }).errors.some((e) => e.path === 'text' && /euro/.test(e.message)))
check('a time zone that is not one is refused', paths({ ...good(), timeZone: 'Mars/Base' }).includes('timeZone'))
check('a sample that is not an object is refused', paths({ ...good(), sample: 'x' }).includes('sample'))
check('too long is refused', paths({ ...good(), text: 'x'.repeat(4001) }).includes('text'))
check('emptying the time zone takes it away', !('timeZone' in setTextProperty({ ...good(), timeZone: 'UTC' }, 'timeZone', '')))
check('its values, in order', JSON.stringify(textValues(good())) === JSON.stringify([
  { path: 'order_id', format: null }, { path: 'current_status', format: 'upper' }, { path: 'amount', format: 'money' }, { path: 'customer.name', format: null }]))

console.log('\nthe words sent')
{
  const out = fillText(good(), posted)
  check('values and formats put in', out.text === 'Order SR-1042 is DELIVERED.\nAmount ₹12,34,567.50 for Asha <!channel> & Co', out.text)
  check('nothing escaped here — a sender escapes for where it posts', out.text.includes('<!channel>'))
  check('a missing value is empty, not "undefined"', fillText({ ...good(), text: 'x{{nope}}y' }, posted).text === 'xy')
  check('a time with no zone is shown as written', fillText({ ...good(), text: '{{updated_at|datetime}}' }, posted).text === '11 Dec 2026, 4:05 pm')
  check('a time with a zone is shown in the design\'s zone (Kolkata unless it says)', fillText({ ...good(), text: '{{paid_at|datetime}}' }, posted).text === '11 Dec 2026, 4:05 pm')
  check('...or in the zone it names', fillText({ ...good(), text: '{{paid_at|datetime}}', timeZone: 'UTC' }, posted).text === '11 Dec 2026, 10:35 am')
  let threw = null
  try { fillText({ ...good(), text: '' }, posted) } catch (e) { threw = e }
  check('a design that would be refused is not sent (TEXT_INVALID)', threw && threw.code === 'TEXT_INVALID' && threw.errors.length)
  const draft = fillText({ ...good(), text: '{{order_id|euro}}' }, posted, { draft: true })
  check('the preview fills what it can and names the problem', draft.text === 'SR-1042' && draft.problems.length === 1)
  check('fillValues is the same filler Slack uses', fillValues('{{amount|number}}', posted) === '12,34,567.5')
  check('sample paths offer values, not lists', textSamplePaths(posted).every((p) => !p.list && !p.of) && textSamplePaths(posted).some((p) => p.path === 'customer.name'))
}

console.log('\nthe designer\'s controller')
{
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  function Probe({ props, out }) { out.current = useTextBuilder(props); return null }
  const out = { current: null }
  const saved = []
  const sent = []
  const props = {
    name: 'Shipment update',
    onSave: async (doc) => { saved.push(doc) },
    onSendTest: async (doc, message, target) => { sent.push({ doc, message, target }) },
    testTargets: [{ id: 'c1:C1', label: '#ops · Acme' }, { id: 'c1:C2', label: '#sales · Acme' }],
    samples: [{ id: 'call1', label: 'SR-1042 · 4:05 pm', payload: posted }]
  }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  check('a new design starts empty and cannot be saved', out.current.document.text === '' && !out.current.validation.ok)
  await act(async () => { await out.current.save() })
  check('...Save does nothing while it is invalid', saved.length === 0)
  await act(async () => { out.current.useSample('call1') })
  check('a call a sender made becomes the sample', out.current.document.sample && out.current.document.sample.order_id === 'SR-1042')
  check('...and its values are offered as {{ is typed', out.current.values.some((v) => v.name === 'customer.name' && /Asha/.test(v.label)))
  await act(async () => { out.current.setSampleText('{ "half": ') })
  check('a half-typed sample does not clear the one there', out.current.sampleError && out.current.document.sample.order_id === 'SR-1042')
  await act(async () => { out.current.setSampleText(JSON.stringify(posted)) })
  await act(async () => { out.current.setMessage('text', 'Order {{order_id}} is {{current_status|upper}}') })
  check('the preview is the words sent for the sample', out.current.preview.text === 'Order SR-1042 is DELIVERED')
  check('dirty, valid, unsaved', out.current.dirty && out.current.validation.ok && out.current.status === 'unsaved')
  await act(async () => { await out.current.save() })
  check('Save hands the design to the host', saved.length === 1 && saved[0].text === 'Order {{order_id}} is {{current_status|upper}}' && !out.current.dirty)
  await act(async () => { out.current.setTestTarget('c1:C2') })
  await act(async () => { await out.current.sendTest() })
  check('a test goes to the place chosen, with the filled words', sent.length === 1 && sent[0].target.id === 'c1:C2' && sent[0].message.text === 'Order SR-1042 is DELIVERED')
  check('...and says where it went', out.current.testResult && out.current.testResult.ok && /#sales/.test(out.current.testResult.message))
  await act(async () => { out.current.setMessage('text', 'changed') })
  check('an edit clears the test\'s result', out.current.testResult === null)
  await act(async () => { r.unmount() })
}

console.log('\nthe client: the text routes')
{
  const seen = []
  const api = createTextApi({ fetch: async (url, init = {}) => { seen.push([init.method, url]); return { ok: true, status: 200, json: async () => ({ samples: [] }) } }, base: '/api/factory/text' })
  await api.samples()
  check('asks the host\'s text routes', seen[0][0] === 'GET' && seen[0][1] === '/api/factory/text/calls')
}

const failed = results.filter(([, ok]) => !ok).length
console.log(failed ? `\n${failed} FAILED` : `\nall ${results.length} passed`)
process.exit(failed ? 1 : 0)
