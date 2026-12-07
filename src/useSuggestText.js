import { useCallback, useEffect, useRef, useState } from 'react'
import { shouldSuggestWord, suggestionsList, takeSuggestion } from './suggestText.js'

/**
 * The controller for text with suggestions (suggestText.js): the text, the
 * cursor, the list, the highlighted one. `suggest(text, caret, { signal })`
 * is the HOST's — it returns [{ insert, label, sub, kind, replace }] — asked
 * after a pause; a newer request (or leaving) aborts the one before.
 *
 * opts: { value, onChange, onEnter, onTake, suggest, minChars = 2, lines = false, delayMs = 180, max = 12 }
 *
 * `onTake(item, { text, caret })`: a suggestion was taken — the WHOLE item the
 * host gave (its own fields too, e.g. which column a value came from), and the
 * text it made. The text alone cannot say what was meant: "Grevenbroich" typed
 * and "Grevenbroich" picked as a city read the same.
 */
export function useSuggestText(opts) {
  const o = opts || {}
  const [caret, setCaret] = useState(0)
  const [items, setItems] = useState([])
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const ask = useRef(null)
  const timer = useRef(null)

  const stop = useCallback(() => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null }
    if (ask.current) { ask.current.abort(); ask.current = null }
  }, [])
  useEffect(() => stop, [stop])

  const request = useCallback((text, at) => {
    stop()
    if (!o.suggest || !shouldSuggestWord(text, at, { minChars: o.minChars, lines: o.lines })) { setItems([]); return }
    timer.current = setTimeout(() => {
      const ctl = new AbortController()
      ask.current = ctl
      Promise.resolve(o.suggest(text, at, { signal: ctl.signal }))
        .then((list) => { if (!ctl.signal.aborted) { setItems(suggestionsList(list, o.max)); setHi(0); setOpen(true) } })
        .catch(() => { if (!ctl.signal.aborted) setItems([]) })
    }, o.delayMs == null ? 180 : o.delayMs)
  }, [o.suggest, o.minChars, o.lines, o.max, o.delayMs, stop])

  const type = useCallback((text, at) => {
    setCaret(at)
    if (o.onChange) o.onChange(text)
    request(text, at)
  }, [o.onChange, request])

  const take = useCallback((item) => {
    const out = takeSuggestion(o.value, caret, item)
    stop()
    setItems([]); setOpen(false)
    if (o.onChange) o.onChange(out.text)
    setCaret(out.caret)
    if (o.onTake) o.onTake(item, out)
    return out
  }, [o.value, o.onChange, o.onTake, caret, stop])

  /** Keys: ↑ ↓ move, Enter or Tab takes the highlighted one, Esc closes; Enter with nothing open is the host's onEnter. */
  const key = useCallback((e) => {
    const showing = open && items.length > 0
    if (showing && e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => (h + 1) % items.length); return null }
    if (showing && e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => (h - 1 + items.length) % items.length); return null }
    if (showing && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); return take(items[Math.min(hi, items.length - 1)]) }
    if (e.key === 'Escape') { setOpen(false); return null }
    // Shift+Enter is a new line (in a multiline box), not "ask".
    if (e.key === 'Enter' && !e.shiftKey && o.onEnter) { e.preventDefault(); stop(); setOpen(false); o.onEnter() }
    return null
  }, [open, items, hi, take, o.onEnter, stop])

  return { caret, setCaret, items, open: open && items.length > 0, hi, setHi, type, take, key, close: () => setOpen(false) }
}
