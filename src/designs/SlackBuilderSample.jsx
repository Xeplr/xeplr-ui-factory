import Palette from './Palette.jsx'
import DesignBar, { SampleBox } from './DesignBar.jsx'
import { Fields, ValueText, getPath } from './BlockFields.jsx'
import { MAX_TABLE_COLUMNS } from '../slack.js'

// The Slack message designer, drawn — the email designer's layout and parts
// (Palette, Fields, ValueText): name and Save on top, the notification line
// and the sample under it, blocks on the left, the message in the middle as
// Slack shows it (filled with the sample), the selected block's settings on
// the right — or the message's own when nothing is selected. Presentation
// only: everything comes from useSlackBuilder.
//
// The middle draws the Block Kit that fillSlack made for the sample — the
// very message that would be sent — not the design: what you see is what the
// channel gets for that sample.

export default function SlackBuilderSample({ ctrl, className, style }) {
  const { document: doc } = ctrl
  const firstProblemBlock = Object.keys(ctrl.errorsByBlock).find((k) => k !== '_message')
  const lineErrors = (ctrl.errorsByBlock._message || []).filter((e) => e.field === 'text' || e.field === 'sample')

  return (
    <div className={'xeplr-factory-builder xeplr-factory-email-builder xeplr-factory-slack-builder' + (className ? ' ' + className : '')} style={style}>
      <DesignBar ctrl={ctrl} onProblems={() => ctrl.select(firstProblemBlock || null)} />

      <div className="xeplr-factory-email-lines">
        <label className="xeplr-factory-email-line">
          <span>Notification line</span>
          <ValueText value={doc.text || ''} values={ctrl.values} onChange={(v) => ctrl.setMessage('text', v)} placeholder="What a phone shows, e.g. Order {{order_id}} delivered" label="Notification line" />
        </label>
        <div className="xeplr-factory-email-line">
          <span>Sample</span>
          {ctrl.samples.length > 0 ? (
            <select className="xeplr-factory-prop-input" value="" onChange={(e) => { if (e.target.value) ctrl.useSample(e.target.value) }} aria-label="Use a call a sender made">
              <option value="">Use a call a sender made…</option>
              {ctrl.samples.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </select>
          ) : <span className="xeplr-factory-prop-help">Paste what the sender posts below, or use a call once one arrives.</span>}
        </div>
        {lineErrors.map((e, i) => <div key={i} className="xeplr-factory-prop-error">{e.field === 'text' ? 'Notification line' : 'Sample'} {e.message}</div>)}
      </div>

      <div className="xeplr-factory-email-body">
        <Palette
          label="Blocks"
          draggable={false}
          groups={ctrl.groups.map((g) => ({ title: g.group, controls: g.types.map((t) => ({ ...t, icon: `slack-${t.type}` })) }))}
          onAdd={(type) => ctrl.addBlock(type)}
          hint={(c) => `Add ${c.label.toLowerCase()} ${ctrl.selected ? 'after the selected block' : 'at the end'}`}
        />

        <section className="xeplr-factory-email-stage" aria-label="The message, as Slack shows it">
          <SlackPreview message={ctrl.preview} selectedId={ctrl.selectedBlock ? ctrl.selectedBlock.id : null} onSelect={ctrl.select} />
          {!doc.blocks.length && <p className="xeplr-factory-email-empty">Add a block from the left to start — a heading, some fields, a button.</p>}
          {ctrl.preview.problems.length > 0 && (
            <ul className="xeplr-factory-slack-notes">{ctrl.preview.problems.map((p, i) => <li key={i}>{p.message}</li>)}</ul>
          )}
        </section>

        <SlackPanel ctrl={ctrl} />
      </div>
    </div>
  )
}

/** The selected block's settings, or the message's own and its sample. */
function SlackPanel({ ctrl }) {
  const block = ctrl.selectedBlock
  const def = ctrl.selectedDef
  if (!block || !def) {
    const errs = (ctrl.errorsByBlock._message || []).filter((e) => e.field !== 'text' && e.field !== 'sample')
    return (
      <aside className="xeplr-factory-panel" aria-label="Message settings">
        <header className="xeplr-factory-panel-head"><span className="xeplr-factory-panel-type">Message</span></header>
        <p className="xeplr-factory-prop-help">Click a block in the message to change it. These apply to the whole message.</p>
        <Fields fields={ctrl.settings.filter((f) => f.path !== 'text')} idBase="slack" valueOf={(path) => getPath(ctrl.document, path)} errors={errs} values={ctrl.values} skip={['text', 'sample']} onChange={(path, v) => ctrl.setMessage(path, v)} />
        <SampleBox ctrl={ctrl} id="xf-slack-sample" offerCalls={false} />
      </aside>
    )
  }
  const errs = ctrl.errorsByBlock[block.id] || []
  const where = ctrl.selected
  const editors = { pairs: Pairs, columns: (p) => <Pairs {...p} noun="Column" max={MAX_TABLE_COLUMNS} namePlaceholder="Heading" valuePlaceholder="{{item.name}}" />, linkButtons: LinkButtons, listPath: (p) => <ListPath {...p} lists={ctrl.lists} /> }
  return (
    <aside className="xeplr-factory-panel" aria-label={`${def.label} settings`}>
      <header className="xeplr-factory-panel-head">
        <span className="xeplr-factory-panel-type">{def.label}</span>
        <span className="xeplr-factory-email-tools">
          <button type="button" className="xeplr-factory-link" aria-label="Move up" title="Move up" disabled={where.index === 0} onClick={() => ctrl.moveBlock(block.id, -1)}>↑</button>
          <button type="button" className="xeplr-factory-link" aria-label="Move down" title="Move down" disabled={where.index === where.list.length - 1} onClick={() => ctrl.moveBlock(block.id, 1)}>↓</button>
          <button type="button" className="xeplr-factory-link" onClick={() => ctrl.copy(block.id)}>Copy</button>
          <button type="button" className="xeplr-factory-link-danger" onClick={() => ctrl.remove(block.id)}>Delete</button>
        </span>
      </header>
      <Fields fields={def.properties || []} idBase={block.id} valueOf={(path) => ctrl.valueOf(block, path)} errors={errs} values={ctrl.values} editors={editors} onChange={(path, v) => ctrl.setProperty(block.id, path, v)} />
    </aside>
  )
}

// ── the Slack blocks' own editors ─────────────────────────────────────────

/** Name/value pairs (a Fields block; a Table's heading and cell): each value a box that takes {{values}}. */
function Pairs({ id, value, values, onChange, noun = 'Field', max = 10, namePlaceholder = 'Name', valuePlaceholder = '{{value}}' }) {
  const list = Array.isArray(value) ? value : []
  const set = (i, patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  return (
    <div id={id} className="xeplr-factory-slack-rows">
      {list.map((f, i) => (
        <div key={i} className="xeplr-factory-slack-row">
          <input className="xeplr-factory-prop-input" value={f.label || ''} onChange={(e) => set(i, { label: e.target.value })} placeholder={namePlaceholder} aria-label={`${noun} ${i + 1} ${namePlaceholder.toLowerCase()}`} />
          <ValueText value={f.value || ''} values={values} onChange={(v) => set(i, { value: v })} placeholder={valuePlaceholder} label={`${noun} ${i + 1} value`} />
          <button type="button" className="xeplr-factory-link-danger" aria-label={`Remove ${noun.toLowerCase()} ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}>✕</button>
        </div>
      ))}
      {list.length < max && <button type="button" className="xeplr-factory-link" onClick={() => onChange([...list, { label: '', value: '' }])}>+ {noun}</button>}
    </div>
  )
}

/** Buttons that open a link: words, where to, and how it looks. */
function LinkButtons({ id, value, values, onChange }) {
  const list = Array.isArray(value) ? value : []
  const set = (i, patch) => onChange(list.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  return (
    <div id={id} className="xeplr-factory-slack-rows">
      {list.map((b, i) => (
        <div key={i} className="xeplr-factory-slack-button">
          <div className="xeplr-factory-slack-row">
            <input className="xeplr-factory-prop-input" value={b.label || ''} onChange={(e) => set(i, { label: e.target.value })} placeholder="Words, e.g. Track shipment" aria-label={`Button ${i + 1} words`} />
            <select className="xeplr-factory-prop-input" value={b.style || ''} onChange={(e) => set(i, { style: e.target.value || undefined })} aria-label={`Button ${i + 1} look`}>
              <option value="">Plain</option>
              <option value="primary">Green</option>
              <option value="danger">Red</option>
            </select>
            <button type="button" className="xeplr-factory-link-danger" aria-label={`Remove button ${i + 1}`} onClick={() => onChange(list.filter((_, j) => j !== i))}>✕</button>
          </div>
          <ValueText value={b.href || ''} values={values} onChange={(v) => set(i, { href: v })} placeholder="Opens: https://… or {{tracking_url}}" label={`Button ${i + 1} link`} />
        </div>
      ))}
      {list.length < 5 && <button type="button" className="xeplr-factory-link" onClick={() => onChange([...list, { label: '', href: '' }])}>+ Button</button>}
    </div>
  )
}

/** Which list of the sample "Each item" goes through: a dropdown, from the sample. */
function ListPath({ id, value, lists, onChange }) {
  const known = lists.some((l) => l.value === value)
  return (
    <select id={id} className="xeplr-factory-prop-input" value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{lists.length ? 'Choose a list…' : 'The sample has no list'}</option>
      {!known && value ? <option value={value}>{value} (not in the sample)</option> : null}
      {lists.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
    </select>
  )
}

// ── the preview: Block Kit, drawn the way Slack draws it ─────────────────

export function SlackPreview({ message, selectedId, onSelect }) {
  const blocks = message.blocks || (message.attachments && message.attachments[0] && message.attachments[0].blocks) || []
  const color = message.attachments && message.attachments[0] ? message.attachments[0].color : null
  return (
    <div className="xeplr-factory-slack">
      <div className="xeplr-factory-slack-who">
        <span className="xeplr-factory-slack-avatar" aria-hidden="true">✦</span>
        <strong>Notifier</strong><span className="xeplr-factory-slack-app">APP</span>
      </div>
      <div className={'xeplr-factory-slack-body' + (color ? ' has-bar' : '')} style={color ? { borderLeftColor: color } : undefined}>
        {blocks.map((b, i) => (
          <div
            key={`${b.block_id}-${i}`}
            className={'xeplr-factory-slack-block' + (b.block_id === selectedId ? ' is-selected' : '')}
            onClick={() => onSelect(b.block_id)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(b.block_id) } }}
          >
            <SlackBlock block={b} />
          </div>
        ))}
      </div>
    </div>
  )
}

function SlackBlock({ block: b }) {
  if (b.type === 'header') return <div className="xeplr-factory-slack-header">{b.text.text}</div>
  if (b.type === 'section' && b.fields) {
    return <div className="xeplr-factory-slack-fields">{b.fields.map((f, i) => <div key={i}><Mrkdwn text={f.text} /></div>)}</div>
  }
  if (b.type === 'section') return <div className="xeplr-factory-slack-text"><Mrkdwn text={b.text.text} /></div>
  if (b.type === 'image') {
    return (
      <figure className="xeplr-factory-slack-image">
        {b.title && <figcaption>{b.title.text}</figcaption>}
        <img src={b.image_url} alt={b.alt_text} />
      </figure>
    )
  }
  if (b.type === 'actions') {
    return (
      <div className="xeplr-factory-slack-actions">
        {b.elements.map((e, i) => <a key={i} href={e.url} target="_blank" rel="noreferrer" onClick={(ev) => ev.preventDefault()} className={'xeplr-factory-slack-btn' + (e.style ? ` is-${e.style}` : '')}>{e.text.text}</a>)}
      </div>
    )
  }
  if (b.type === 'table') {
    const settings = b.column_settings || []
    const words = (c) => (c.type === 'raw_text' ? c.text : ((((c.elements || [])[0] || {}).elements || []).map((e) => e.text).join('')))
    const align = (j) => ((settings[j] || {}).align === 'right' ? 'right' : undefined)
    const [head, ...rows] = b.rows || []
    return (
      <div className="xeplr-factory-slack-table-wrap">
        <table className="xeplr-factory-slack-table">
          <thead><tr>{(head || []).map((c, j) => <th key={j} style={{ textAlign: align(j) }}>{words(c)}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} style={{ textAlign: align(j) }}>{words(c)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    )
  }
  if (b.type === 'divider') return <hr className="xeplr-factory-slack-divider" />
  if (b.type === 'context') return <div className="xeplr-factory-slack-context">{b.elements.map((e, i) => <Mrkdwn key={i} text={e.text} />)}</div>
  return null
}

const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

/**
 * Slack's marks, drawn: *bold*, _slanted_, ~struck~, `code`, <url|words>,
 * new lines. The text is fillSlack's, so values in it are already escaped
 * and cannot draw marks of their own.
 */
export function Mrkdwn({ text }) {
  const out = []
  const re = /<([^|>]+)\|([^>]+)>|<(https?:[^>]+)>|\*([^*\n]+)\*|_([^_\n]+)_|~([^~\n]+)~|`([^`\n]+)`|\n/g
  let last = 0
  let m
  let k = 0
  const s = String(text || '')
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(unescape(s.slice(last, m.index)))
    if (m[1]) out.push(<a key={k++} href={m[1]} target="_blank" rel="noreferrer" onClick={(e) => e.preventDefault()}>{unescape(m[2])}</a>)
    else if (m[3]) out.push(<a key={k++} href={m[3]} target="_blank" rel="noreferrer" onClick={(e) => e.preventDefault()}>{unescape(m[3])}</a>)
    else if (m[4]) out.push(<strong key={k++}>{unescape(m[4])}</strong>)
    else if (m[5]) out.push(<em key={k++}>{unescape(m[5])}</em>)
    else if (m[6]) out.push(<s key={k++}>{unescape(m[6])}</s>)
    else if (m[7]) out.push(<code key={k++}>{unescape(m[7])}</code>)
    else out.push(<br key={k++} />)
    last = m.index + m[0].length
  }
  if (last < s.length) out.push(unescape(s.slice(last)))
  return <>{out}</>
}
