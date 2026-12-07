// TEXT WITH SUGGESTIONS AS YOU TYPE, inside a sentence — a question to Ask,
// a condition, a search. Unlike the `autocomplete` control (suggest.js),
// which sets a whole field to a picked value, this completes the WORD at the
// cursor, or — for a suggestion that is a whole line, like a question asked
// before — replaces the text. Pure: no React (the hook is useSuggestText.js,
// the view designs/SuggestTextBox.jsx). The host says what to suggest.

/** The word the cursor is in or just after → { start, end, word } (letters, digits, _ . $ ' -). */
export function wordAt(text, caret) {
  const s = String(text || '')
  const at = caret == null ? s.length : Math.max(0, Math.min(caret, s.length))
  let start = at
  while (start > 0 && /[\p{L}\p{N}_.$'-]/u.test(s[start - 1])) start--
  let end = at
  while (end < s.length && /[\p{L}\p{N}_.$'-]/u.test(s[end])) end++
  return { start, end, word: s.slice(start, at) }
}

/**
 * A suggestion taken → { text, caret }. `item.replace` 'all' puts its
 * `insert` in place of the whole text; otherwise it replaces the word at
 * the cursor. `item.caret` (optional) is where the cursor goes inside
 * `insert`, default its end; a space is added after a word when none follows.
 */
export function takeSuggestion(text, caret, item) {
  const s = String(text || '')
  const put = String(item && item.insert != null ? item.insert : (item && item.label) || '')
  if (item && item.replace === 'all') return { text: put, caret: item.caret != null ? item.caret : put.length }
  const w = wordAt(s, caret)
  const after = s.slice(w.end)
  const space = after && /^\s/.test(after) ? '' : (item && item.noSpace ? '' : ' ')
  const next = s.slice(0, w.start) + put + space + after
  return { text: next, caret: w.start + (item && item.caret != null ? item.caret : put.length + space.length) }
}

/** Whether to ask the host now: a word of `minChars` letters at the cursor, or the whole text when `lines` is on. */
export function shouldSuggestWord(text, caret, opts) {
  const o = opts || {}
  const min = o.minChars == null ? 2 : o.minChars
  const w = wordAt(text, caret).word
  return w.length >= min || (Boolean(o.lines) && String(text || '').trim().length >= min)
}

/** The host's answer, made safe to show: at most `max`, each with a label and something to insert. */
export function suggestionsList(list, max) {
  return (Array.isArray(list) ? list : [])
    .filter((x) => x && (x.insert != null || x.label))
    .slice(0, max || 12)
    .map((x, i) => ({ key: x.key || (x.replace || 'w') + ':' + i + ':' + String(x.insert != null ? x.insert : x.label), ...x }))
}
