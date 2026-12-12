// The Slack document: its changes, what it refuses, the Block Kit it makes
// for what a sender posted, and the values a sample offers.
import {
  SLACK_KIND, createSlack, addSlackBlock, setSlackBlockProps, moveSlackBlock, removeSlackBlock, copySlackBlock, setSlackProperty,
  validateSlack, slackErrorsByBlock, slackValues, samplePaths, slackWhen, fillSlack, slackBlockGroups
} from '../src/model.js'

const results = []
const check = (name, cond, extra) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (cond || extra === undefined ? '' : ' — ' + JSON.stringify(extra))) }
const throws = (fn, re) => { try { fn(); return false } catch (e) { return re ? re.test(e.message) || re.test(e.code || '') : true } }
const paths = (doc) => validateSlack(doc).errors.map((e) => e.path)

// What Shiprocket-like senders post: a nested object with a list.
const posted = {
  order_id: 'SR-1042', current_status: 'DELIVERED', amount: 1234567.5, awb: '7712',
  customer: { name: 'Asha <!channel> & Co', city: 'Pune' },
  tracking_url: 'https://track.example.com/7712?a=1&b=2',
  updated_at: '2026-12-11 16:05:00',
  items: [{ name: 'Wall art', quantity: 2 }, { name: 'Lamp', quantity: 1 }, { name: 'Rug', quantity: 3 }]
}

function sample() {
  let d = createSlack({ id: 'shipment_update', name: 'Shipment update', text: 'Order {{order_id}} is {{current_status|lower}}', sample: posted })
  d = addSlackBlock(d, 'header').doc
  d = setSlackBlockProps(d, 'b1', { text: 'Order {{order_id}} delivered' })
  d = addSlackBlock(d, 'text').doc
  d = setSlackBlockProps(d, 'b2', { text: 'For **{{customer.name}}**, see [tracking]({{tracking_url}})' })
  d = addSlackBlock(d, 'fields').doc
  d = setSlackBlockProps(d, 'b3', { fields: [{ label: 'Amount', value: '₹{{amount|money}}' }, { label: 'City', value: '{{customer.city}}' }] })
  d = addSlackBlock(d, 'list').doc
  d = setSlackBlockProps(d, 'b4', { items: 'items', text: '• {{item.name}} × {{item.quantity}}', max: 2 })
  d = addSlackBlock(d, 'buttons').doc
  d = setSlackBlockProps(d, 'b5', { buttons: [{ label: 'Track shipment', href: '{{tracking_url}}', style: 'primary' }] })
  d = addSlackBlock(d, 'divider').doc
  d = addSlackBlock(d, 'context').doc
  d = setSlackBlockProps(d, 'b7', { text: 'Updated {{updated_at|datetime}}' })
  return d
}

console.log('the document')
const d = sample()
check('a new message is a Slack document with no blocks', createSlack({ id: 'x', name: 'X' }).kind === SLACK_KIND && createSlack({ id: 'x', name: 'X' }).blocks.length === 0)
check('blocks are added at the end, b1…b7', d.blocks.map((b) => b.id).join() === 'b1,b2,b3,b4,b5,b6,b7')
check('...or after a block', addSlackBlock(d, 'divider', { after: 'b1' }).doc.blocks[1].type === 'divider')
check('an unknown type is refused, naming Slack', throws(() => addSlackBlock(d, 'video'), /Unknown Slack block/))
check('a Slack message has no columns', throws(() => addSlackBlock(d, 'text', { into: { id: 'b1', column: 0 } }), /no columns/))
check('moved, copied, removed: the email\'s edits, one copy', moveSlackBlock(d, 'b2', -1).blocks[0].id === 'b2' &&
  copySlackBlock(d, 'b6').doc.blocks.length === 8 && removeSlackBlock(d, 'b6').blocks.length === 6)
check('the bar colour is set, and cleared', setSlackProperty(d, 'color', '#22c55e').color === '#22c55e' && !('color' in setSlackProperty(setSlackProperty(d, 'color', '#22c55e'), 'color', '')))
check('the palette groups the blocks', slackBlockGroups().map((g) => g.group).join() === 'Text,Media,Actions,Layout')

console.log('\nwhat it refuses')
check('the sample message is valid', validateSlack(d).ok, validateSlack(d).errors)
check('no notification line: refused — phones show it', paths({ ...d, text: '' }).includes('text'))
check('no blocks: refused', paths({ ...d, blocks: [] }).includes('blocks'))
check('a heading over 150 characters: Slack\'s limit', paths(setSlackBlockProps(d, 'b1', { text: 'x'.repeat(151) })).includes('blocks[0].props.text'))
check('11 fields: Slack\'s limit is 10', paths(setSlackBlockProps(d, 'b3', { fields: Array.from({ length: 11 }, () => ({ label: 'a', value: 'b' })) })).includes('blocks[2].props.fields'))
check('a button that goes nowhere', paths(setSlackBlockProps(d, 'b5', { buttons: [{ label: 'Go', href: 'javascript:alert(1)' }] })).includes('blocks[4].props.buttons[0].href'))
check('"Each item" with no list chosen', paths(setSlackBlockProps(d, 'b4', { items: '' })).includes('blocks[3].props.items'))
check('a format that does not exist is named', validateSlack(setSlackBlockProps(d, 'b2', { text: '{{amount|euros}}' })).errors.some((e) => /"euros" is not a format/.test(e.message)))
check('a bad colour', paths({ ...d, color: 'green' }).includes('color'))
check('errors by block, for the panel', slackErrorsByBlock(d, validateSlack(setSlackBlockProps(d, 'b1', { text: '' })).errors).b1[0].field === 'text')

console.log('\nthe message, for what was posted')
const m = fillSlack(d, posted)
const block = (id) => m.blocks.find((b) => b.block_id === id)
check('the notification line, with a format', m.text === 'Order SR-1042 is delivered', m.text)
check('a heading is plain words', block('b1').type === 'header' && block('b1').text.text === 'Order SR-1042 delivered')
check('**bold** becomes Slack\'s *bold*, a [link](…) Slack\'s <url|words>', block('b2').text.text.startsWith('For *Asha') && block('b2').text.text.endsWith('<https://track.example.com/7712?a=1&b=2|tracking>'), block('b2').text.text)
check('a value cannot ping a channel or make markup: < > & escaped', /Asha &lt;!channel&gt; &amp; Co/.test(block('b2').text.text) && !/<!channel>/.test(JSON.stringify(m)))
check('fields: name in bold, the value under it, money grouped the Indian way', block('b3').fields[0].text === '*Amount*\n₹12,34,567.50', block('b3').fields[0].text)
check('"Each item": a line per item, then "and 1 more"', block('b4').text.text === '• Wall art × 2\n• Lamp × 1\n_and 1 more_', block('b4').text.text)
check('a button opens the filled link', block('b5').elements[0].url === posted.tracking_url && block('b5').elements[0].style === 'primary')
check('a date and time', block('b7').elements[0].text === 'Updated 11 Dec 2026, 4:05 pm', block('b7').elements[0].text)
check('a bar colour puts the blocks in an attachment', (() => { const c = fillSlack({ ...d, color: '#22c55e' }, posted); return !c.blocks && c.attachments[0].color === '#22c55e' && c.attachments[0].blocks.length === 7 })())
check('a missing value is empty — no "undefined", no ** left behind', fillSlack(d, { ...posted, customer: {} }).blocks[1].text.text === `For , see <${posted.tracking_url}|tracking>` &&
  !/undefined/.test(JSON.stringify(fillSlack(d, { order_id: 1, tracking_url: 'https://x.y' }))), fillSlack(d, { ...posted, customer: {} }).blocks[1].text.text)
const at = (v, tz) => fillSlack({ ...setSlackBlockProps(d, 'b7', { text: '{{t|datetime}}' }), ...(tz ? { timeZone: tz } : {}) }, { ...posted, t: v }).blocks.find((b) => b.block_id === 'b7').elements[0].text
check('a time with a zone is an instant: shown in India by default', at('2026-12-11T10:35:00Z') === '11 Dec 2026, 4:05 pm', at('2026-12-11T10:35:00Z'))
check('...or in the message\'s own zone', at('2026-12-11T10:35:00Z', 'Europe/London') === '11 Dec 2026, 10:35 am', at('2026-12-11T10:35:00Z', 'Europe/London'))
check('...an epoch too', at(Date.UTC(2026, 11, 11, 10, 35) / 1000) === '11 Dec 2026, 4:05 pm')
check('a word where a date was expected is shown as it came', at('soon') === 'soon')
check('an unknown time zone is refused', paths({ ...d, timeZone: 'Mars/Base' }).includes('timeZone'))
check('an empty list makes no block', !fillSlack(d, { ...posted, items: [] }).blocks.some((b) => b.block_id === 'b4'))
check('a link a value made that Slack cannot open: refused', throws(() => fillSlack(d, { ...posted, tracking_url: 'javascript:alert(1)' }), /SLACK_BAD_VALUE/))
check('an unfinished message is refused at send', throws(() => fillSlack({ ...d, text: '' }, posted), /SLACK_INVALID/))

console.log('\nthe designer\'s preview (draft)')
const draft = fillSlack(setSlackBlockProps(d, 'b1', { text: '' }), { ...posted, tracking_url: 'nope' }, { draft: true })
check('an unfinished block is left out and named', !draft.blocks.some((b) => b.block_id === 'b1') && draft.problems.some((p) => p.id === 'b1' && /Heading/.test(p.message)))
check('a bad link is dropped and said, never thrown', draft.problems.some((p) => /Slack cannot open it/.test(p.message)) && !draft.blocks.some((b) => b.block_id === 'b5'))

console.log('\nvalues and the sample')
const used = slackValues(d).map((v) => v.path + (v.format ? '|' + v.format : ''))
check('the values a message uses, with formats', used.includes('order_id') && used.includes('amount|money') && used.includes('item.name'), used)
const offered = samplePaths(posted)
check('the sample offers its paths', offered.some((p) => p.path === 'customer.name' && p.value === 'Asha <!channel> & Co'))
check('...a list as a list', offered.some((p) => p.path === 'items' && p.list && p.value === '3 items'))
check('...and its items\' values as item.x', offered.some((p) => p.path === 'item.name' && p.of === 'items' && p.value === 'Wall art'))
check('a sample\'s size is capped', samplePaths(Object.fromEntries(Array.from({ length: 1000 }, (_, i) => ['k' + i, i]))).length === 300)

console.log('\nonly when')
check('no rules: always', slackWhen([], posted) && slackWhen(undefined, posted))
check('a path equals a value', slackWhen([{ field: 'current_status', op: 'eq', value: 'DELIVERED' }], posted))
check('...a nested path, a number', slackWhen([{ field: 'customer.city', op: 'eq', value: 'Pune' }, { field: 'amount', op: 'gt', value: 1000 }], posted))
check('...and a rule that does not hold', !slackWhen([{ field: 'current_status', op: 'eq', value: 'RTO' }], posted))

console.log('\na table')
{
  const order = { order_id: 'SR-1', lines: [{ name: 'Wall art <!channel>', price: 1499 }, { name: 'Lamp', price: '899.5' }, { name: 'Rug *big*', price: 12000 }] }
  let t = createSlack({ id: 't', name: 'T', text: 'Order {{order_id}}', sample: order })
  t = addSlackBlock(t, 'table').doc
  const id = t.blocks[0].id
  check('added with two columns to start from', t.blocks[0].props.columns.length === 2)
  t = setSlackBlockProps(t, id, { items: 'lines', columns: [{ label: 'Item', value: '{{item.name}}' }, { label: 'Price', value: '₹{{item.price|money}}' }] })
  check('a table on a list, with columns: valid', validateSlack(t).ok, validateSlack(t).errors)
  const made = fillSlack(t, order).blocks[0]
  check('Slack\'s own table block, with our id', made.type === 'table' && made.block_id === id)
  check('a heading row, bold, then a row per item', made.rows.length === 4 && made.rows[0][0].type === 'rich_text' && made.rows[0][0].elements[0].elements[0].style.bold && made.rows[0][1].elements[0].elements[0].text === 'Price')
  check('cells are plain words, values filled and formatted', made.rows[1][0].type === 'raw_text' && made.rows[1][1].text === '₹1,499.00' && made.rows[2][1].text === '₹899.50', made.rows)
  check('a value is shown as written: no marks, no ping, nothing escaped', made.rows[1][0].text === 'Wall art <!channel>' && made.rows[3][0].text === 'Rug *big*')
  check('amounts line up on the right; words wrap', made.column_settings[1].align === 'right' && made.column_settings[0].is_wrapped === true && !made.column_settings[0].align)
  const many = { order_id: 'SR-2', lines: Array.from({ length: 130 }, (_, i) => ({ name: 'Item ' + i, price: i })) }
  const big = fillSlack(t, many).blocks[0]
  check('a long list: 98 rows, then "and 32 more" — 100 in all, Slack\'s limit', big.rows.length === 100 && big.rows[99][0].text === 'and 32 more', big.rows.length)
  const capped = fillSlack(setSlackBlockProps(t, id, { max: 2 }), order).blocks[0]
  check('"At most" cuts it, saying how many more', capped.rows.length === 4 && capped.rows[3][0].text === 'and 1 more')
  const wide = { order_id: 'SR-3', lines: Array.from({ length: 90 }, () => ({ name: 'x'.repeat(400), price: 1 })) }
  const sized = fillSlack(t, wide).blocks[0]
  const chars = sized.rows.flat().reduce((n, c) => n + (c.text || c.elements[0].elements[0].text).length, 0)
  check('never over Slack\'s 10,000 characters: rows stop, and say so', chars <= 10000 && /more$/.test(sized.rows[sized.rows.length - 1][0].text), chars)
  check('an empty list makes no table', fillSlack(t, { order_id: 'x', lines: [] }).blocks.length === 0)
  check('an empty cell shows a dash, never an empty cell', fillSlack(t, { order_id: 'x', lines: [{ price: 1 }] }).blocks[0].rows[1][0].text === '—')
  check('no list chosen: refused', paths(setSlackBlockProps(t, id, { items: '' })).includes('blocks[0].props.items'))
  check('no columns: refused', paths(setSlackBlockProps(t, id, { columns: [] })).includes('blocks[0].props.columns'))
  check('21 columns: refused, Slack\'s limit is 20', paths(setSlackBlockProps(t, id, { columns: Array.from({ length: 21 }, () => ({ label: 'a', value: 'b' })) })).includes('blocks[0].props.columns'))
  check('a column with no heading, or nothing under it: refused', paths(setSlackBlockProps(t, id, { columns: [{ label: '', value: '{{item.name}}' }, { label: 'P', value: '' }] })).join() === 'blocks[0].props.columns[0].label,blocks[0].props.columns[1].value')
  check('"At most" over 98: refused', paths(setSlackBlockProps(t, id, { max: 99 })).includes('blocks[0].props.max'))
  check('in the palette, under Text', slackBlockGroups().find((g) => g.group === 'Text').types.some((x) => x.type === 'table' && x.label === 'Table'))
  check('a bar colour puts the table in the attachment, as every block', fillSlack(setSlackProperty(t, 'color', '#22c55e'), order).attachments[0].blocks[0].type === 'table')
}

const failed = results.filter(([, ok]) => !ok).length
console.log(failed ? `\n${failed} FAILED` : `\nall ${results.length} passed`)
process.exit(failed ? 1 : 0)
