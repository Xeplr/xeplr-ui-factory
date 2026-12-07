// Text with suggestions inside a sentence (src/suggestText.js, useSuggestText):
// the word at the cursor, taking a word or a whole line, when to ask, and the
// controller — a newer request aborts the older one, keys pick, Enter asks.
globalThis.IS_REACT_ACT_ENVIRONMENT = true
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import { wordAt, takeSuggestion, shouldSuggestWord, suggestionsList } from '../src/suggestText.js'
import { useSuggestText } from '../src/useSuggestText.js'

const results = []
const check = (n, c, x) => { results.push(c); console.log((c ? '  ok   ' : '  FAIL ') + n + (c || x === undefined ? '' : ' — ' + JSON.stringify(x))) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

check('the word at the cursor', wordAt('sales for nor', 13).word === 'nor' && wordAt('sales for nor', 13).start === 10)
check('...in the middle of a sentence, up to the cursor', wordAt('sales for nor by month', 13).word === 'nor' && wordAt('sales for nor by month', 13).end === 13)
check('...words of other letters too', wordAt('ventes à Zürich', 15).word === 'Zürich')
const w = takeSuggestion('sales for nor by month', 13, { insert: 'North' })
check('taking a word: it replaces the one at the cursor, no double space', w.text === 'sales for North by month' && w.caret === 15, w)
const end = takeSuggestion('sales for nor', 13, { insert: 'North' })
check('...at the end: a space after it, the cursor after the space', end.text === 'sales for North ' && end.caret === 16, end)
const all = takeSuggestion('how many ord', 12, { insert: 'how many orders were received last month', replace: 'all' })
check('a whole line (a question asked before) replaces the text', all.text === 'how many orders were received last month' && all.caret === all.text.length)
check('a function: the cursor inside it', takeSuggestion('x con', 5, { insert: 'contains()', caret: 9, noSpace: true }).text === 'x contains()' && takeSuggestion('x con', 5, { insert: 'contains()', caret: 9, noSpace: true }).caret === 11)
check('ask after two letters of a word', !shouldSuggestWord('sales n', 7) && shouldSuggestWord('sales no', 8))
check('...or for the whole text when lines are on', shouldSuggestWord('how ', 4, { lines: true }) && !shouldSuggestWord('how ', 4))
check('the list: at most max, each with a key; nothing to insert dropped', suggestionsList([{ insert: 'a' }, null, {}, { label: 'b' }, { insert: 'c' }], 2).length === 2 && suggestionsList(null).length === 0)

// The controller, as a page uses it.
let ctrl = null
let value = ''
const asked = []
function Host(props) { ctrl = useSuggestText(props); return null }
function render(extra) {
  return createElement(Host, Object.assign({
    value, onChange: (v) => { value = v },
    delayMs: 5,
    suggest: (text, caret, { signal }) => { asked.push({ text, signal }); return Promise.resolve([{ insert: 'North', kind: 'value' }, { insert: 'Northwest', kind: 'value' }]) }
  }, extra))
}
let root
await act(async () => { root = create(render()) })
await act(async () => { value = 'sales no'; ctrl.type('sales no', 8); value = 'sales nor'; ctrl.type('sales nor', 9) })
await act(async () => { await wait(30) })
check('typing fast asks once, for the newest text', asked.length === 1 && asked[0].text === 'sales nor', asked.map((a) => a.text))
await act(async () => { root.update(render()) })
check('the list shows', ctrl.open && ctrl.items.length === 2)
await act(async () => { ctrl.key({ key: 'ArrowDown', preventDefault() {} }) })
check('↓ moves to the next', ctrl.hi === 1)
let took
await act(async () => { took = ctrl.key({ key: 'Enter', preventDefault() {} }) })
check('Enter takes it', took && value === 'sales Northwest ', value)
await act(async () => { root.update(render()) })
check('...and the list closes', !ctrl.open)
let entered = 0
await act(async () => { root.update(render({ onEnter: () => { entered++ } })) })
await act(async () => { ctrl.key({ key: 'Enter', preventDefault() {} }) })
check('Enter with no list open is the host\'s (ask the question)', entered === 1)
await act(async () => { ctrl.key({ key: 'Enter', shiftKey: true, preventDefault() {} }) })
check('Shift+Enter is a new line, not the host\'s Enter', entered === 1)
await act(async () => { value = 'sales so'; ctrl.type('sales so', 8) })
await act(async () => { await wait(30) })
const pending = asked[asked.length - 1]
await act(async () => { value = 'sales sou'; ctrl.type('sales sou', 9) })
check('a newer request aborts the one before', pending.signal.aborted === true)
await act(async () => { await wait(30) })
const last = asked[asked.length - 1]
await act(async () => { root.unmount() })
check('leaving aborts what is still asked', last.text === 'sales sou' && last.signal.aborted === true)

const failed = results.filter((r) => !r).length
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
