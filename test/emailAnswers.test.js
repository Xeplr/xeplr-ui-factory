// Answer buttons in an email: the block, what it refuses, the links it makes
// (answer:<words>), and how a send's link() sees them.
import { createEmail, addBlock, setBlockProps, emailHtml, validateEmail, fillEmail, emailWarnings, answerHref, answerOf, emailAsksAnswer, ANSWER_PREFIX } from '../src/model.js'

const results = []
const check = (name, cond) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name) }

let d = createEmail({ id: 'approve', name: 'Approve order', subject: 'Approve order {{orderNo}}?' })
const added = addBlock(d, 'answers')
d = added.doc
const id = added.id || d.blocks[0].id
check('a new Answer buttons block says Yes / No', d.blocks[0].type === 'answers' && d.blocks[0].props.first === 'Yes' && d.blocks[0].props.second === 'No')
check('the document says it asks for an answer', emailAsksAnswer(d) && !emailAsksAnswer(createEmail({ id: 'x', name: 'x', subject: 'x' })))

const made = emailHtml(d)
const hrefs = made.html.match(/href="[^"]+"/g) || []
check('each answer is a link to answer:<words>', hrefs.includes('href="answer:Yes"') && hrefs.includes('href="answer:No"') && hrefs.length === 2)
check('the plain text says what to answer', /Answer: Yes \/ No/.test(made.text))
check('it draws as every mail client does (no warnings)', emailWarnings(made.html).length === 0)

d = setBlockProps(d, id, { first: 'Approve it', second: 'Send back', third: 'Ask me later' })
const three = emailHtml(d).html
check('three answers, words encoded in the link', three.includes('href="answer:Approve%20it"') && three.includes('href="answer:Ask%20me%20later"'))
check('the answer read back from the link', answerOf('answer:Approve%20it') === 'Approve it' && answerOf('https://x.y') === null && answerOf('ANSWER:No') === 'No' && answerOf('answer:%E0%A4%A') === null)
check('answerHref and answerOf agree', answerOf(answerHref('Oui, d’accord')) === 'Oui, d’accord' && answerHref('x').startsWith(ANSWER_PREFIX))

const errs = (props) => validateEmail(setBlockProps(d, id, props)).errors.map((e) => e.message).join(' | ')
check('the first two cannot be empty', /first answer cannot be empty/i.test(errs({ first: ' ' })) && /second answer cannot be empty/i.test(errs({ second: '' })))
check('two buttons cannot give the same answer', /same answer/.test(errs({ first: 'Yes', second: 'yes', third: '' })))
check('an answer is plain words, not a {{value}}', /plain words/.test(errs({ first: '{{x}}' })))
check('long answers are refused', /under 40/.test(errs({ second: 'x'.repeat(41) })))

// At send: the link() a tracked send gives sees each answer link, in order.
const seen = []
fillEmail(emailHtml(d), { orderNo: 'PO-7' }, { link: (url) => { seen.push(url); return 'https://t.example/c/' + seen.length } })
check('a send\'s link() is handed every answer link', seen.join(',') === 'answer:Approve%20it,answer:Send%20back,answer:Ask%20me%20later')

const failed = results.filter((r) => !r[1]).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
