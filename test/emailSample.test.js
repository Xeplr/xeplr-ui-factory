// The email designer on the message designers' shared parts: an email keeps a
// SAMPLE (made-up values to design with), the preview and "Send a test" are
// filled with it — a value it lacks stays showing as {{name}} — and the
// controller (useEmailBuilder) is rendered for real: sample, values offered,
// test with its target, an edit clearing the result. A bad sample link is
// said, not drawn; a real send never sees the sample.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import {
  createEmail, addBlock, setBlockProps, setEmailProperty, validateEmail, emailHtml, fillEmail, sampleValues, emailWarnings, MAX_SAMPLE_BYTES
} from '../src/model.js'
import { useEmailBuilder } from '../src/useEmailBuilder.js'

const results = []
const check = (name, cond, extra) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (cond || extra === undefined ? '' : ' — ' + JSON.stringify(extra))) }
const paths = (doc) => validateEmail(doc).errors.map((e) => e.path)

function approval() {
  let d = createEmail({ id: 'needs_ok', name: 'Needs your OK', subject: '{{taskTitle}} needs your OK, {{firstName}}' })
  d = addBlock(d, 'heading').doc
  d = setBlockProps(d, 'b1', { text: 'Hello {{firstName}}' })
  d = addBlock(d, 'text').doc
  d = setBlockProps(d, 'b2', { text: 'Version {{version}} of {{project.name}} is waiting.' })
  d = addBlock(d, 'button').doc
  d = setBlockProps(d, 'b3', { label: 'Open it', href: '{{link}}' })
  return d
}

console.log('\nthe document keeps a sample')
{
  const d = approval()
  check('no sample: valid', validateEmail(d).ok)
  check('a sample object: valid', validateEmail(setEmailProperty(d, 'sample', { firstName: 'Asha' })).ok)
  check('a sample that is not an object is refused', paths({ ...d, sample: 'Asha' }).includes('sample'))
  check('a sample too big is refused', paths({ ...d, sample: { x: 'a'.repeat(MAX_SAMPLE_BYTES) } }).includes('sample'))
  const gone = setEmailProperty(setEmailProperty(d, 'sample', { a: 1 }), 'sample', undefined)
  check('no sample (undefined) takes it away', !('sample' in gone))
  check('the sent HTML never carries the sample', !/Asha/.test(emailHtml(setEmailProperty(d, 'sample', { firstName: 'Asha' })).html))
}

console.log('\nsampleValues: what the preview and the test are filled with')
{
  const d = approval()
  const v = sampleValues(d, { firstName: 'Asha', project: { name: 'Sea-view house' }, link: 'https://app.example/t/1' })
  check('a value the sample holds, by its path', v.firstName === 'Asha' && v['project.name'] === 'Sea-view house')
  check('a value it lacks stays showing as {{name}}', v.version === '{{version}}' && v.taskTitle === '{{taskTitle}}')
  const filled = fillEmail(emailHtml(d), v)
  check('filled: the words read as sent', /Hello Asha/.test(filled.html) && /Sea-view house/.test(filled.html) && filled.subject === '{{taskTitle}} needs your OK, Asha')
  check('...a missing link stays {{link}}, not refused', fillEmail(emailHtml(d), sampleValues(d, {})).html.includes('href="{{link}}"'))
  check('...the filled email passes the client checks', emailWarnings(filled.html).length === 0)
  check('no sample at all: every value shows as itself', Object.entries(sampleValues(d, undefined)).every(([k, x]) => x === `{{${k}}}`))

  let r = createEmail({ id: 'list', name: 'Late tasks', subject: 'Late' })
  r = addBlock(r, 'rows').doc
  r = setBlockProps(r, 'b1', { source: 'tasks', columns: [{ key: 'title', label: 'Task' }] })
  check('a table of rows gets the sample\'s list', Array.isArray(sampleValues(r, { tasks: [{ title: 'Kitchen' }] }).tasks))
  check('...or none (no {{tasks}} text in a table)', !('tasks' in sampleValues(r, { tasks: 'not a list' })))
}

console.log('\nthe designer\'s controller, rendered')
{
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  function Probe({ props, out }) { out.current = useEmailBuilder(props); return null }
  const out = { current: null }
  const sent = []
  const props = {
    document: approval(),
    values: [{ name: 'link', label: 'The link to the task' }],
    onSave: async () => {},
    onSendTest: async (doc, message, target) => { sent.push({ doc, message, target }) },
    testTargets: [{ id: 'me', label: 'me@studio.example' }, { id: 'client', label: 'client@example.com' }],
    samples: [{ id: 'real', label: 'Kitchen layout, v2', payload: { firstName: 'Ravi', version: 2, project: { name: 'Hill house' } } }]
  }
  let r
  await act(async () => { r = create(createElement(Probe, { props, out })) })
  check('no sample: the preview shows {{values}}', /Hello \{\{firstName\}\}/.test(out.current.preview.html))
  check('the shared parts are there: setMessage, sample, test targets', typeof out.current.setMessage === 'function' && typeof out.current.setSampleText === 'function' && out.current.testTargets.length === 2)
  await act(async () => { out.current.setSampleText('{ "firstName": "Asha", "project": { "name": "Sea-view house" }, "tasks": [{ "title": "Kitchen" }] }') })
  check('a typed sample is kept on the email', out.current.document.sample && out.current.document.sample.firstName === 'Asha')
  check('...the preview is filled with it', /Hello Asha/.test(out.current.preview.html) && /Sea-view house/.test(out.current.preview.html))
  check('...still selectable: its blocks keep their marks', /data-block="b1"/.test(out.current.preview.html))
  check('...a value it lacks still shows', /Version \{\{version\}\}/.test(out.current.preview.html))
  check('the host\'s values first, then the sample\'s', out.current.values[0].name === 'link' && out.current.values.some((v) => v.name === 'project.name' && v.label === 'Sea-view house'))
  check('...a list in the sample is offered as a list (a table of rows)', out.current.values.some((v) => v.name === 'tasks' && v.list === true))
  await act(async () => { out.current.useSample('real') })
  check('a real call becomes the sample in one click', out.current.document.sample.firstName === 'Ravi')
  await act(async () => { out.current.setTestTarget('client') })
  await act(async () => { await out.current.sendTest() })
  check('a test goes where chosen, filled with the sample', sent.length === 1 && sent[0].target.id === 'client' && /Hello Ravi/.test(sent[0].message.html) && sent[0].message.subject === '{{taskTitle}} needs your OK, Ravi')
  check('...with no designer marks in it', !/data-block/.test(sent[0].message.html))
  check('...and says where it went', out.current.testResult && out.current.testResult.ok && /client@example\.com/.test(out.current.testResult.message))
  await act(async () => { out.current.setEmail('subject', 'Changed') })
  check('an edit clears the test\'s result', out.current.testResult === null)
  await act(async () => { out.current.setSampleText('{ "link": "javascript:alert(1)" }') })
  check('a sample link that cannot go in an email is said, not drawn', /cannot go in an email/.test(out.current.preview.sampleProblem || ''))
  await act(async () => { await out.current.sendTest() })
  check('...and the test is refused, saying why', sent.length === 1 && out.current.testResult && !out.current.testResult.ok)
  await act(async () => { out.current.setSampleText('') })
  check('an empty sample box takes the sample away', out.current.document.sample === undefined && /Hello \{\{firstName\}\}/.test(out.current.preview.html))
  await act(async () => { r.unmount() })
}

console.log('\nwhat hosts already pass keeps working')
{
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  function Probe({ props, out }) { out.current = useEmailBuilder(props); return null }
  const out = { current: null }
  const sent = []
  let r
  await act(async () => { r = create(createElement(Probe, { props: { document: approval(), onSendTest: async (doc, drawn) => { sent.push(drawn) } }, out })) })
  check('no testTargets: no choice, the host decides', out.current.testTargets === null && out.current.canSendTest)
  await act(async () => { await out.current.sendTest() })
  check('onSendTest(doc, { subject, html, text }) as before', sent.length === 1 && typeof sent[0].html === 'string' && typeof sent[0].text === 'string' && /Hello \{\{firstName\}\}/.test(sent[0].html))
  check('...and says "Test sent"', out.current.testResult && out.current.testResult.message === 'Test sent')
  await act(async () => { r.unmount() })
}

const failed = results.filter(([, ok]) => !ok).length
console.log(failed ? `\n${failed} FAILED` : `\nall ${results.length} passed`)
process.exit(failed ? 1 : 0)
