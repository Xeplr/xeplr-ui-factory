import { useRef, useState } from 'react'
import { boxStyle, fieldStyle } from './styles.js'
import { Steps } from './listExtras.jsx'
import { RunButton } from './ButtonsView.jsx'
import { rowButtonFor } from '../details.js'

// A RECORD'S DETAILS, DRAWN — sections side by side (one under another on a
// phone), each a title and label / value rows or a list of items with their
// pictures; "More" opens what the function keeps for when it is asked.
// Presentation only: the sections and the asking are the controller's
// (useRecordDetails.js). On the canvas it shows what it will hold.

export default function DetailsView({ node, design, details }) {
  // A row's button (rowButtons), while it is asked or pressed; and the row it was on, for its message.
  const [running, setRunning] = useState(null)
  const p = node.props || {}
  const style = { ...fieldStyle(p.style), ...boxStyle(p.style), '--xf-details-columns': p.columns || 2 }

  if (design || !details) {
    return (
      <div className="xeplr-factory-details xeplr-factory-details--design" style={style}>
        {p.title && <div className="xeplr-factory-details-title">{p.title}</div>}
        <span className="xeplr-factory-hint">
          {p.detailsFrom ? `What is known about the record, from “${p.detailsFrom}”` : 'Pick the function its details come from, in Properties.'}
        </span>
      </div>
    )
  }

  const nothing = !details.loading && !details.error && !details.waiting && details.sections.length === 0
  if (nothing && !p.empty) return null
  return (
    <div className="xeplr-factory-details" style={style} aria-busy={details.loading || undefined}>
      {p.title && <div className="xeplr-factory-details-title">{p.title}</div>}
      {details.error && <span className="xeplr-factory-details-error" role="alert">{details.error}</span>}
      {nothing && <span className="xeplr-factory-hint">{p.empty}</span>}
      <Sections sections={details.sections} columns={p.columns || 2} node={node} panel={details.rowPanel || null} running={running} onRun={setRunning} />
      {details.canShowMore && (
        <button type="button" className="xeplr-factory-secondary xeplr-factory-details-more" onClick={details.showMore}>{p.moreLabel || 'More'}</button>
      )}
      {details.more && (
        <div className="xeplr-factory-details-extra">
          {details.more.loading && <span className="xeplr-factory-hint">Loading…</span>}
          {details.more.error && <span className="xeplr-factory-details-error" role="alert">{details.more.error}</span>}
          <Sections sections={details.more.sections} columns={1} node={node} panel={details.rowPanel || null} running={running} onRun={setRunning} />
          {!details.more.loading && (
            <button type="button" className="xeplr-factory-secondary xeplr-factory-details-more" onClick={details.hideMore}>Less</button>
          )}
        </div>
      )}
      {running && details.rowPanel && <RunButton button={running.button} preset={running.values} panel={details.rowPanel} onClose={() => setRunning(null)} />}
    </div>
  )
}

// The record's own line, its journey and its videos go across the top; the other
// sections pack into columns under them, each as tall as it is, so a short
// one never leaves a hole beside a long one.
function Sections({ sections, columns = 2, node, panel, running, onRun }) {
  if (!sections.length) return null
  const WIDE = ['header', 'journey', 'video']
  const wide = sections.filter((s) => WIDE.includes(s.kind))
  const boxes = sections.filter((s) => !WIDE.includes(s.kind))
  return (
    <>
      {wide.map((s, i) => (s.kind === 'header' ? <Header key={'w' + i} section={s} /> : s.kind === 'video' ? <Video key={'w' + i + s.src} section={s} /> : (
        <Journey key={'w' + i + (s.tabs ? s.tabs.map((t) => t.label).join('|') : '')} section={s} />
      )))}
      {boxes.length > 0 && <Boxes sections={boxes} columns={columns} node={node} panel={panel} running={running} onRun={onRun} />}
    </>
  )
}

/** Seconds as the player shows them: 1:05, or 1:02:05 past an hour. */
export function clockOf(seconds) {
  const t = Math.max(0, Math.floor(Number(seconds) || 0))
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

// A RECORDED VIDEO, PLAYED IN THE PAGE — the browser's own player (play,
// pause, seek, volume, full screen; seeking needs a server that answers
// Range requests), and under it a button per mark that jumps there and plays.
function Video({ section: s }) {
  const ref = useRef(null)
  const jump = (at) => {
    const v = ref.current
    if (!v) return
    v.currentTime = at
    const played = v.play()
    if (played && played.catch) played.catch(() => {})
  }
  return (
    <section className="xeplr-factory-details-video">
      {s.title && <h4 className="xeplr-factory-details-section-title">{s.title}</h4>}
      <video ref={ref} className="xeplr-factory-details-video-player" controls preload="metadata" playsInline poster={s.poster || undefined}>
        <source src={s.src} type={s.type || undefined} />
        This browser cannot play this video.
      </video>
      {s.marks.length > 0 && (
        <div className="xeplr-factory-details-video-marks" role="group" aria-label={(s.title || 'Video') + ': jump to'}>
          {s.marks.map((m, i) => (
            <button key={i} type="button" className="xeplr-factory-details-video-mark" onClick={() => jump(m.at)}>
              <span className="xeplr-factory-details-video-at">{clockOf(m.at)}</span> {m.label}
            </button>
          ))}
        </div>
      )}
    </section>
  )
}

function Header({ section: s }) {
  return (
    <header className="xeplr-factory-details-header">
      <div className="xeplr-factory-details-header-main">
        <span className="xeplr-factory-details-header-title">{s.title}</span>
        {s.badges.map((b, i) => <span key={i} className={`xeplr-factory-details-pill xeplr-factory-details-pill--${b.tone}`}>{b.text}</span>)}
      </div>
      {(s.sub || s.aside) && (
        <div className="xeplr-factory-details-header-line">
          {s.sub && <span>{s.sub}</span>}
          {s.aside && <span className="xeplr-factory-details-header-aside">{s.aside}</span>}
        </div>
      )}
    </header>
  )
}

// Never more columns than boxes: two boxes share the width, not a third of it each.
function Boxes({ sections, columns, node, panel, running, onRun }) {
  return (
    <div className="xeplr-factory-details-grid" style={{ '--xf-details-columns': Math.max(1, Math.min(columns, sections.length)) }}>
      {sections.map((s, i) => (
        <section key={i} className="xeplr-factory-details-section">
          {s.title && <h4 className="xeplr-factory-details-section-title">{s.title}</h4>}
          {s.items.length > 0 && (
            <ul className="xeplr-factory-details-items">
              {s.items.map((it, j) => (
                <li key={j} className={'xeplr-factory-details-item' + (it.href ? ' xeplr-factory-details-item--link' : '')}>
                  <ItemBody item={it} />
                </li>
              ))}
            </ul>
          )}
          {s.rows.length > 0 && (
            <dl className="xeplr-factory-details-rows">
              {s.rows.map((r, j) => (
                <Row key={j} row={r} node={node} panel={panel} onRun={onRun} />
              ))}
            </dl>
          )}
        </section>
      ))}
    </div>
  )
}

// An item: its picture, name and detail — the whole of it a link when it has one (its page on the shop).
function ItemBody({ item: it }) {
  const inner = (
    <>
      {it.src ? <img src={it.src} alt="" loading="lazy" /> : <span className="xeplr-factory-details-noimg" aria-hidden="true" />}
      <span className="xeplr-factory-details-item-text">
        {it.name && <span className="xeplr-factory-details-item-name">{it.name}</span>}
        {it.detail && <span className="xeplr-factory-details-item-detail">{it.detail}</span>}
      </span>
      {it.qty !== null && <span className="xeplr-factory-details-qty">× {it.qty}</span>}
    </>
  )
  if (!it.href) return inner
  return <a className="xeplr-factory-details-item-link" href={it.href} target={/^https?:/i.test(it.href) ? '_blank' : undefined} rel="noreferrer">{inner}</a>
}

// A row: its label and value, and the button it offers (rowButtons) at its end — Remove on a cost line.
function Row({ row: r, node, panel, onRun }) {
  const offered = panel ? rowButtonFor(node, r) : null
  const shown = offered && panel.buttons.find((b) => b.id === offered.button.id)
  return (
    <div className={'xeplr-factory-details-row' + (r.tone ? ' xeplr-factory-details-row--' + r.tone : '') + (shown ? ' xeplr-factory-details-row--button' : '')}>
      {r.label && <dt>{r.label}</dt>}
      <dd>{r.href ? <a href={r.href} target={/^https?:/i.test(r.href) ? '_blank' : undefined} rel="noreferrer">{r.text}</a> : r.text}</dd>
      {shown && (
        <button type="button" className={'xeplr-factory-details-row-button' + (shown.variant === 'danger' ? ' xeplr-factory-details-row-button--danger' : '')}
          disabled={shown.disabled || panel.pressing === shown.id}
          aria-label={`${shown.label}: ${[r.label, r.text].filter(Boolean).join(' — ')}`}
          onClick={() => { panel.clearNote(); onRun({ button: { ...shown, ask: offered.button.ask }, values: offered.values }) }}>
          {shown.label}
        </button>
      )}
    </div>
  )
}

// A JOURNEY — and, with tabs, one per stage (an order's trips): a press on a tab shows its own.
function Journey({ section: s }) {
  const [shown, setShown] = useState(s.tabs ? s.selected : 0)
  const tab = s.tabs ? s.tabs[Math.min(shown, s.tabs.length - 1)] : null
  return (
    <section className="xeplr-factory-details-journey">
      {s.title && <h4 className="xeplr-factory-details-section-title">{s.title}</h4>}
      {s.tabs && s.tabs.length > 1 && (
        <div className="xeplr-factory-details-tabs" role="radiogroup" aria-label={s.title || 'Which one'}>
          {s.tabs.map((t, i) => (
            <label key={i} className={'xeplr-factory-details-tab' + (i === shown ? ' xeplr-factory-details-tab--on' : '')}>
              <input type="radio" name={'xf-journey-' + (s.title || '') + s.tabs.length} checked={i === shown} onChange={() => setShown(i)} />
              <span className="xeplr-factory-details-tab-label">{t.label}</span>
              {t.sub && <span className="xeplr-factory-details-tab-sub">{t.sub}</span>}
            </label>
          ))}
        </div>
      )}
      <Steps value={tab ? tab.steps : s.steps} notYet="Not yet" />
    </section>
  )
}
