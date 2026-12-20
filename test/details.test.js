// A RECORD'S DETAILS — read-only sections from a function (details.js): what a
// screen may say and what an answer becomes.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { validateDocument, createScreen, addControl, setNodeProperty, nodeFunctions, inputNodes, DETAILS_EVENT, detailsOf, safeHref, safeVideoSrc, videoMarksOf, detailsProblems, rowButtonFor, buttonById, MAX_ROW_BUTTON_VALUES, MAX_ROWS, MAX_SECTIONS, MAX_VIDEO_MARKS, MAX_VIDEO_SRC, screenFromSpec, SCREEN_LAYOUTS } from '../src/model.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function screen(props, source = 'orders') {
  let doc = createScreen({ id: 'order_view', name: 'Order', source })
  const added = addControl(doc, 'details')
  doc = added.document
  Object.entries({ detailsFrom: 'orderDetails', ...props }).forEach(([k, v]) => { doc = setNodeProperty(doc, added.node.id, 'props.' + k, v) })
  return doc
}

console.log('what a screen may say')
{
  const doc = screen({ title: 'Order', columns: 3, moreLabel: 'More about it', empty: 'Nothing known' })
  check('a details panel: valid', errs(doc).length === 0, errs(doc).join('; '))
  check('its function is listed under "recordDetails"', same(nodeFunctions(doc), [{ event: DETAILS_EVENT, name: 'orderDetails', at: 'nodes[0].props.detailsFrom' }]))
  check('it is not a field', inputNodes(doc).length === 0)
  const e = errs(screen({ detailsFrom: undefined, columns: 4 }))
  check('no function, four columns: each refused', e.some((x) => x.includes('props.detailsFrom') && x.includes('"recordDetails"')) && e.some((x) => x.includes('props.columns')), e.join('; '))
  const nosrc = errs(screen({}, null))
  check('a screen with no table: refused', nosrc.some((x) => x.includes('needs the screen to have a "source"')), nosrc.join('; '))
}

console.log('what an answer becomes')
{
  const out = detailsOf({ more: true, sections: [
    { title: 'Contact', rows: [
      { label: 'Phone', text: '+91 98450', href: 'tel:+9198450' },
      { label: 'Mail', text: 'a@b.in', href: 'mailto:a@b.in' },
      { label: 'Web', text: 'site', href: 'https://gharart.com' },
      { label: 'Bad', text: 'x', href: 'javascript:alert(1)' },
      { label: 'Empty', text: '   ' },
      { label: 'Status', text: 'Delivered', tone: 'success' },
      { label: 'Odd', text: 'y', tone: 'neon' },
      { text: 'no label' }
    ] },
    { title: 'Products', items: [{ src: 'https://cdn/x.jpg', name: 'Horse', detail: 'GA-HR-01', qty: 2 }, { name: 'No picture', qty: '' }, { detail: 'nothing to name it' }, { src: 'data:x', name: 'bad src' }] },
    { title: 'Empty', rows: [{ label: 'a', text: '' }] },
    null
  ] })
  const contact = out.sections[0]
  check('two sections kept, the empty one dropped', same(out.sections.map((s) => s.title), ['Contact', 'Products']))
  check('rows with nothing to say are dropped', contact.rows.length === 7 && !contact.rows.some((r) => r.label === 'Empty'))
  check('tel:, mailto: and https links kept', same(contact.rows.slice(0, 3).map((r) => r.href), ['tel:+9198450', 'mailto:a@b.in', 'https://gharart.com']))
  check('a script link is dropped — the text stays', contact.rows[3].href === null && contact.rows[3].text === 'x')
  check('a tone is one of the badge tones, or none', contact.rows[4].tone === 'success' && contact.rows[5].tone === null)
  check('a row with no label', contact.rows[6].label === null && contact.rows[6].text === 'no label')
  const items = out.sections[1].items
  check('items: a name or a picture each; a picture only from http(s)', items.length === 3 && items[0].qty === 2 && items[1].qty === null && items[2].src === null, JSON.stringify(items))
  check('"more" is said by the function', out.more === true && detailsOf({ sections: [] }).more === false)
  check('anything else is no sections, not an error', detailsOf(null).sections.length === 0 && detailsOf('x').sections.length === 0)
  check('at most 50 rows a section', detailsOf([{ rows: Array.from({ length: 80 }, (_, i) => ({ text: 'r' + i })) }]).sections[0].rows.length === MAX_ROWS)
  check('safeHref: only http(s), tel and mailto', safeHref('HTTPS://x') && safeHref('tel:1') && !safeHref('ftp://x') && !safeHref('  javascript:x'))
}

console.log('a header line, a journey, and a screen that flows')
{
  const out = detailsOf({ sections: [
    { kind: 'header', title: '#GA3068', sub: 'Naresh, Chennai', aside: '₹8,883 · COD', badges: [{ text: 'Ordered', tone: 'accent' }, { text: 'odd', tone: 'neon' }, { text: '' }] },
    { kind: 'header', title: '' },
    { kind: 'journey', title: 'Timeline', steps: [{ label: 'Placed', at: '19 Nov', done: true }, { label: 'Packed' }, { at: 'no label' }] },
    { kind: 'journey', steps: [] },
    { title: 'Contact', rows: [{ label: 'Phone', text: '1' }] }
  ] })
  check('kinds kept in order; an empty header and journey dropped', same(out.sections.map((s) => s.kind), ['header', 'journey', 'facts']), JSON.stringify(out.sections.map((s) => s.kind)))
  check('a header: title, line, aside, pills — an unknown tone is muted, an empty pill dropped',
    same(out.sections[0], { kind: 'header', title: '#GA3068', sub: 'Naresh, Chennai', badges: [{ text: 'Ordered', tone: 'accent' }, { text: 'odd', tone: 'muted' }], aside: '₹8,883 · COD' }), JSON.stringify(out.sections[0]))
  check('a journey: its steps, reached or not; one without a label dropped',
    out.sections[1].steps.length === 2 && out.sections[1].steps[0].done && out.sections[1].steps[0].tone === 'success' && !out.sections[1].steps[1].done)
  const doc = screenFromSpec({ name: 'Order', source: 'orders', layout: 'flow', fields: [{ label: 'Name' }] })
  check('a spec\'s layout reaches the screen, and flow is valid', doc.layout === 'flow' && errs(doc).length === 0, errs(doc).join('; '))
  check('another layout: refused', errs({ ...doc, layout: 'grid' }).some((e) => e.startsWith('layout:')) && SCREEN_LAYOUTS.join() === 'fixed,flow')
}

console.log('a recorded video')
{
  const out = detailsOf({ sections: [
    { kind: 'header', title: 'Anuradha Singh' },
    { kind: 'video', title: 'Interview video', src: '/api/recording-play/abc.def', type: 'video/webm;codecs=vp9,opus', poster: 'https://cdn/still.jpg',
      marks: [{ at: 95.55, label: 'Question 2' }, { at: 0, label: 'Question 1' }, { at: 0, label: 'Question 1' }, { at: -3, label: 'before it began' }, { at: 'x', label: 'no time' }, { at: 12 }, { at: null, label: 'null' }] },
    { kind: 'video', src: 'javascript:alert(1)' },
    { kind: 'video', src: '//evil.example/v.mp4' },
    { kind: 'video', src: 'https://videos.example/v.mp4', type: 'text/html', poster: '/still.jpg' },
    { title: 'Result', rows: [{ label: 'Result', text: 'Pending' }] }
  ] })
  check('a video is kept in its place; one with no playable address is dropped', same(out.sections.map((s) => s.kind), ['header', 'video', 'video', 'facts']), JSON.stringify(out.sections.map((s) => s.kind)))
  const v = out.sections[1]
  check('a video: its title, address, type and picture', v.title === 'Interview video' && v.src === '/api/recording-play/abc.def' && v.type === 'video/webm;codecs=vp9,opus' && v.poster === 'https://cdn/still.jpg', JSON.stringify(v))
  check('its marks: in time order, each once, a tenth of a second; none without a time or a label, none before the start',
    same(v.marks, [{ at: 0, label: 'Question 1' }, { at: 95.6, label: 'Question 2' }]), JSON.stringify(v.marks))
  const w = out.sections[2]
  check('a type that is not a video\'s, and a picture not on the web: left out', w.type === null && w.poster === null && w.title === null && same(w.marks, []), JSON.stringify(w))
  check('safeVideoSrc: the web and the app\'s own paths, nothing else',
    safeVideoSrc('https://x/v.mp4') && safeVideoSrc('HTTP://x/v') && safeVideoSrc('/api/p/1') && !safeVideoSrc('//x/v') && !safeVideoSrc('/\\x') &&
    !safeVideoSrc('data:video/mp4;base64,AA') && !safeVideoSrc('blob:https://x/1') && !safeVideoSrc('api/p') && !safeVideoSrc('') && !safeVideoSrc(null) &&
    !safeVideoSrc('/' + 'a'.repeat(MAX_VIDEO_SRC)))
  check('at most ' + MAX_VIDEO_MARKS + ' marks', videoMarksOf(Array.from({ length: 150 }, (_, i) => ({ at: i, label: 'm' + i }))).length === MAX_VIDEO_MARKS)
  check('marks that are not a list: none', same(videoMarksOf('x'), []) && same(videoMarksOf(null), []))
}

console.log('limits and plain values')
{
  const many = (section) => detailsOf(Array.from({ length: MAX_SECTIONS + 5 }, () => section)).sections.length
  check('at most ' + MAX_SECTIONS + ' sections — of every kind', [
    { kind: 'header', title: 'H' },
    { kind: 'journey', steps: [{ label: 'Placed', done: true }] },
    { kind: 'video', src: '/api/v/1' },
    { title: 'Box', rows: [{ text: 'r' }] }
  ].every((sec) => many(sec) === MAX_SECTIONS))
  const n = detailsOf([{ rows: [{ label: 'Count', text: 42 }, { label: 'Object', text: { a: 1 } }] }]).sections[0].rows
  check('a number is shown as text; anything else is nothing', n.length === 1 && n[0].text === '42', JSON.stringify(n))
  check('a journey with a title keeps it', detailsOf([{ kind: 'journey', title: 'Timeline', steps: [{ label: 'Placed' }] }]).sections[0].title === 'Timeline')
  const it = detailsOf([{ items: [{ name: 'Lamp', qty: null }, { name: 'Vase', qty: '3' }, { name: 'Bowl', qty: 'many' }] }]).sections[0].items
  check('an item\'s quantity: a number, or none', same(it.map((i) => i.qty), [null, 3, null]), JSON.stringify(it))
}

console.log('a details panel\'s props')
{
  const at = 'nodes[0]'
  check('nothing set: no problems', detailsProblems(undefined, at).length === 0 && detailsProblems({}, at).length === 0)
  check('every prop right: no problems', detailsProblems({ title: 'T', columns: 2, moreLabel: 'More', empty: 'None' }, at).length === 0)
  const bad = detailsProblems({ title: 1, columns: 5, moreLabel: false, empty: [] }, at).map((e) => e.path)
  check('each wrong prop refused', same(bad, [at + '.props.title', at + '.props.columns', at + '.props.moreLabel', at + '.props.empty']), JSON.stringify(bad))
}

console.log('a button on a row (rowButtons) and a link on an item')
{
  const REMOVE = { id: 'remove-cost', label: 'Remove', action: 'removeOrderCost', variant: 'danger',
    ask: { title: 'Remove a cost', note: 'Why (optional)', fields: [{ name: 'lineId', label: 'Cost', type: 'choice', required: true, optionsFrom: 'orderCostLines' }] } }
  const doc = screen({ rowButtons: [REMOVE] })
  check('a panel with row buttons: valid', errs(doc).length === 0, errs(doc).join('; '))
  check('the button is the screen\'s, found by its id (what a press names)', Boolean(buttonById(doc, 'remove-cost')))
  check('its functions are checked at publish', nodeFunctions(doc).some((f) => f.name === 'removeOrderCost') && nodeFunctions(doc).some((f) => f.name === 'orderCostLines'))
  check('not a list: refused', errs(screen({ rowButtons: 'remove' })).some((e) => /rowButtons: must be a list of buttons/.test(e)))
  const out = detailsOf({ sections: [{ title: 'Costs', rows: [
    { label: 'Trip 1', text: 'Shipping ₹80', button: { id: 'remove-cost', values: { lineId: 'c1', bad: { x: 1 }, 'no way': 'x' }, title: 'Remove Shipping ₹80?' } },
    { label: 'Trip 2', text: 'Invoice ₹75' },
    { label: 'Trip 3', text: 'Box ₹5', button: { id: '<script>' } }
  ] }, { title: 'Items', items: [{ name: 'Vase', href: 'https://gharart.com/products/vase' }, { name: 'Bad', href: 'javascript:alert(1)' }] }] })
  const rows = out.sections[0].rows
  check('a row\'s button: its id, the values its fields are given (plain ones only), its title', same(rows[0].button, { id: 'remove-cost', values: { lineId: 'c1' }, title: 'Remove Shipping ₹80?' }), JSON.stringify(rows[0].button))
  check('a row without one, or a bad id: none', rows[1].button === null && rows[2].button === null)
  const node = doc.nodes[0]
  const got = rowButtonFor(node, rows[0])
  check('pressed as the panel\'s button, with the row\'s title and values', got && got.button.action === 'removeOrderCost' && got.button.ask.title === 'Remove Shipping ₹80?' && got.values.lineId === 'c1')
  check('an id the panel has not: nothing to press', rowButtonFor(node, { button: { id: 'other', values: {} } }) === null)
  check('at most ' + MAX_ROW_BUTTON_VALUES + ' values', Object.keys(detailsOf({ sections: [{ rows: [{ text: 'x', button: { id: 'a', values: Object.fromEntries(Array.from({ length: 30 }, (_, k) => ['v' + k, 'x'])) } }] }] }).sections[0].rows[0].button.values).length === MAX_ROW_BUTTON_VALUES)
  const items = out.sections[1].items
  check('an item\'s link: a web address kept, anything else dropped', items[0].href === 'https://gharart.com/products/vase' && items[1].href === null)
}

console.log('a journey with tabs (an order\'s trips)')
{
  const step = (label, done) => ({ label, at: done ? '1 Dec' : '', done })
  const out = detailsOf({ sections: [{ kind: 'journey', title: 'Timeline', selected: 1, tabs: [
    { label: 'Trip 1 · To the customer', steps: [step('Placed', true), step('Delivered', true)] },
    { label: 'Trip 2 · Coming back', sub: 'AWB R1', steps: [step('AWB given', true), step('Received', false)] },
    { label: 'No steps', steps: [] },
    { label: '', steps: [step('x', true)] }
  ] }, { kind: 'journey', tabs: [{ label: 'Only', steps: [step('A', true)] }], selected: 9 }] })
  const j = out.sections[0]
  check('tabs with steps and a label kept, the rest dropped', j.tabs.length === 2 && j.tabs[1].sub === 'AWB R1', JSON.stringify(j.tabs))
  check('the one shown first: as said', j.selected === 1 && j.steps[0].label === 'AWB given')
  check('said out of range: the last', out.sections[1].selected === 0)
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
