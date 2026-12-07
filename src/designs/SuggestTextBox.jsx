import { useRef } from 'react'
import { useSuggestText } from '../useSuggestText.js'

/**
 * TEXT WITH SUGGESTIONS AS YOU TYPE — the view (../useSuggestText.js holds
 * the state, ../suggestText.js the rules). A box, and under it what the host
 * suggests for the word at the cursor: each line its label, a line under it
 * (`sub`) and what kind it is (`kind`, e.g. "value", "column", "asked before").
 *
 * props: value, onChange(text), onEnter(), onTake(item, { text, caret }), suggest(text, caret, { signal }),
 *        placeholder, minChars, lines, multiline, disabled, autoFocus, ariaLabel, className
 * Classes `xeplr-suggest-*` (styles in factory.css), so a host can restyle it.
 */
export default function SuggestTextBox(props) {
  const ref = useRef(null)
  const s = useSuggestText(props)
  const Tag = props.multiline ? 'textarea' : 'input'
  function after(out) {
    if (!out) return
    requestAnimationFrame(() => {
      const el = ref.current
      if (el) { el.focus(); try { el.setSelectionRange(out.caret, out.caret) } catch (e) { /* not a text box */ } }
    })
  }
  return (
    <div className={'xeplr-suggest' + (props.className ? ' ' + props.className : '')}>
      <Tag
        ref={ref}
        className="xeplr-suggest-input"
        value={props.value || ''}
        placeholder={props.placeholder}
        disabled={props.disabled}
        autoFocus={props.autoFocus}
        aria-label={props.ariaLabel || props.placeholder}
        aria-autocomplete="list"
        aria-expanded={s.open}
        spellCheck={false}
        autoComplete="off"
        rows={props.multiline ? (props.rows || 2) : undefined}
        onChange={(e) => s.type(e.target.value, e.target.selectionStart || 0)}
        onKeyDown={(e) => after(s.key(e))}
        onClick={(e) => s.setCaret(e.target.selectionStart || 0)}
        onBlur={() => setTimeout(s.close, 120)}
      />
      {s.open && (
        <ul className="xeplr-suggest-list" role="listbox">
          {s.items.map((it, i) => (
            <li key={it.key} role="option" aria-selected={i === s.hi}
              className={'xeplr-suggest-item' + (i === s.hi ? ' is-on' : '')}
              onMouseEnter={() => s.setHi(i)}
              onMouseDown={(e) => { e.preventDefault(); after(s.take(it)) }}>
              <span className="xeplr-suggest-text">
                <span className="xeplr-suggest-label">{it.label || it.insert}</span>
                {it.sub && <span className="xeplr-suggest-sub">{it.sub}</span>}
              </span>
              {it.kind && <span className="xeplr-suggest-kind">{it.kind}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
