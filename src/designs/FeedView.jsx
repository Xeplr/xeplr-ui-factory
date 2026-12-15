import { useRef, useState } from 'react'
import { boxStyle, fieldStyle } from './styles.js'
import { filePicker } from '../controls.js'
import { initials, fileViewKind } from '../feed.js'
import { RunButton } from './ButtonsView.jsx'
import { fileLabel as fileName } from '../values.js'
import { useFilePreview } from '../useFilePreview.js'
import { useFileViewer } from '../useFileViewer.js'
import FileViewer from './FileViewer.jsx'

// A RECORD'S FEED, DRAWN — comments as full rows (avatar, name, badge, when,
// what was said, its files), cards (a decision, an approval: heading, files,
// ticks, buttons), the record's history as quiet one-line rows between them,
// and the box to write a comment. Pictures and PDFs open in the viewer. Presentation only: the
// entries, the switch and the posting are the controller's (useFeeds.js).
//
// On the canvas (design) it shows what it will look like, with no entries.

export default function FeedView({ node, design, feed }) {
  // A feed entry's button (entryButtons), while it is asked or pressed; and the entry last pressed on, for its message.
  const [running, setRunning] = useState(null)
  const [ranOn, setRanOn] = useState(null)
  const viewer = useFileViewer(feed ? feed.readFile : null)
  const p = node.props || {}
  const style = { ...fieldStyle(p.style), ...boxStyle(p.style) }

  if (design || !feed) {
    return (
      <div className="xeplr-factory-feed xeplr-factory-feed--design" style={style}>
        {p.title && <div className="xeplr-factory-feed-head"><span className="xeplr-factory-feed-title">{p.title}</span></div>}
        <span className="xeplr-factory-hint">
          {p.entriesFrom ? `Comments and history from “${p.entriesFrom}”` : 'Pick the function its entries come from, in Properties.'}
        </span>
        {p.compose && p.compose.screen && <div className="xeplr-factory-feed-compose"><span className="xeplr-factory-feed-input xeplr-factory-feed-input--design">{p.compose.placeholder || 'Write a comment…'}</span></div>}
      </div>
    )
  }

  return (
    <div className="xeplr-factory-feed" style={style}>
      {(p.title || (p.eventsSwitch && feed.hasEvents)) && (
        <div className="xeplr-factory-feed-head">
          {p.title && <span className="xeplr-factory-feed-title">{p.title}</span>}
          {p.eventsSwitch && feed.hasEvents && (
            <label className="xeplr-factory-feed-switch">
              <input type="checkbox" checked={feed.commentsOnly} onChange={(e) => feed.setCommentsOnly(e.target.checked)} />
              Comments only
            </label>
          )}
        </div>
      )}
      {feed.compose && p.order !== 'oldest' && <Compose node={node} compose={feed.compose} />}
      <div className="xeplr-factory-feed-entries" aria-busy={feed.loading || undefined}>
        {feed.waiting && <span className="xeplr-factory-hint">Save first — comments belong to a saved record.</span>}
        {feed.error && <span className="xeplr-factory-feed-error" role="alert">{feed.error}</span>}
        {!feed.waiting && !feed.error && !feed.loading && feed.entries.length === 0 && (
          <span className="xeplr-factory-hint">{p.empty || 'Nothing here yet.'}</span>
        )}
        {feed.entries.map((e) => (e.kind === 'event'
          ? <EventRow key={e.id} entry={e} />
          : <CommentRow key={e.id} entry={e} readFile={feed.readFile} convert={feed.convert} onOpenFile={viewer.open}
              panel={feed.entryPanel ? feed.entryPanel(e) : null} ranHere={ranOn === e.id}
              onRun={(button, panel) => { setRanOn(e.id); setRunning({ button, panel }) }} />))}
      </div>
      {running && <RunButton button={running.button} panel={running.panel} onClose={() => setRunning(null)} />}
      {feed.compose && p.order === 'oldest' && <Compose node={node} compose={feed.compose} />}
      <FileViewer viewer={viewer} />
    </div>
  )
}

// On the comment's right: turn it into a task, or — once it is one — the
// task it became, which opens it.
function ConvertAction({ entry, convert }) {
  if (!convert) return null
  if (entry.converted) {
    const label = entry.converted.text ? `Became “${entry.converted.text}”` : 'Converted'
    return convert.canOpen(entry)
      ? <button type="button" className="xeplr-factory-feed-converted" onClick={() => convert.open(entry)} title="Open it">✓ {label}</button>
      : <span className="xeplr-factory-feed-converted">✓ {label}</span>
  }
  if (!convert.can(entry)) return null
  return <button type="button" className="xeplr-factory-secondary xeplr-factory-feed-convert" onClick={() => convert.start(entry)}>{convert.label}</button>
}

// A comment's own buttons (the feed's entryButtons it offers): "Notify team".
function EntryButtons({ panel, onRun }) {
  if (!panel || !panel.buttons.length) return null
  return panel.buttons.map((b) => (
    <button key={b.id} type="button" disabled={b.disabled || panel.pressing === b.id}
      className={`xeplr-factory-feed-convert ${b.variant === 'danger' ? 'xeplr-factory-danger' : b.variant === 'primary' ? 'xeplr-factory-primary' : 'xeplr-factory-secondary'}`}
      onClick={() => onRun(b, panel)}>{panel.pressing === b.id ? `${b.label}…` : b.label}</button>
  ))
}

function CommentRow({ entry, readFile, convert, panel, ranHere, onRun, onOpenFile }) {
  const name = entry.author ? entry.author.name : ''
  const note = ranHere && panel && panel.note && panel.buttons.some((b) => b.id === panel.note.button) ? panel.note : null
  const files = entry.files.length > 0 && (
    <div className="xeplr-factory-feed-files">
      {entry.files.map((f, i) => <Attachment key={f.path} file={f} readFile={readFile} onOpen={() => onOpenFile(entry.files, i)} />)}
    </div>
  )
  if (entry.card) return <CardRow entry={entry} name={name} files={files} note={note} panel={panel} onRun={onRun} />
  return (
    <div className="xeplr-factory-feed-comment">
      <span className="xeplr-factory-feed-avatar" aria-hidden="true">{initials(name)}</span>
      <div className="xeplr-factory-feed-body">
        <div className="xeplr-factory-feed-meta">
          {name && <strong>{name}</strong>}
          {entry.author && entry.author.badge && <span className="xeplr-factory-feed-badge">{entry.author.badge}</span>}
          {entry.at && <span className="xeplr-factory-feed-at">{entry.at}</span>}
          <span className="xeplr-factory-feed-actions">
            <EntryButtons panel={panel} onRun={onRun} />
            <ConvertAction entry={entry} convert={convert} />
          </span>
        </div>
        {note && <div className={`xeplr-factory-feed-note${note.kind === 'error' ? ' xeplr-factory-feed-error' : ''}`} role={note.kind === 'error' ? 'alert' : 'status'}>{note.text}</div>}
        {entry.sub && <div className="xeplr-factory-feed-sub">{entry.sub}</div>}
        {entry.text && <div className="xeplr-factory-feed-text">{entry.text}</div>}
        {files}
      </div>
    </div>
  )
}

// A CARD — a decision or an approval inside the discussion: its heading, who
// and when, what was decided, its files (the final ones badged), who has
// agreed (✓) and who not yet (○), and its buttons (Agree / Not yet).
function CardRow({ entry, name, files, note, panel, onRun }) {
  const c = entry.card
  return (
    <div className={`xeplr-factory-feed-card${c.tone ? ` xeplr-factory-feed-card--${c.tone}` : ''}`}>
      <div className="xeplr-factory-feed-card-head">
        {c.title && <span className="xeplr-factory-feed-card-title">{c.title}</span>}
        <span className="xeplr-factory-feed-card-who">
          {[name, entry.author && entry.author.badge, entry.at].filter(Boolean).join(' · ')}
        </span>
      </div>
      {entry.sub && <div className="xeplr-factory-feed-sub">{entry.sub}</div>}
      {entry.text && <div className="xeplr-factory-feed-card-text">{entry.text}</div>}
      {files}
      {c.ticks.length > 0 && (
        <ul className="xeplr-factory-feed-ticks">
          {c.ticks.map((t, i) => <li key={i} className={t.done ? 'xeplr-factory-feed-tick--done' : undefined}><span aria-hidden="true">{t.done ? '✓' : '○'}</span> {t.label}</li>)}
        </ul>
      )}
      {panel && panel.buttons.length > 0 && <div className="xeplr-factory-feed-card-acts"><EntryButtons panel={panel} onRun={onRun} /></div>}
      {note && <div className={`xeplr-factory-feed-note${note.kind === 'error' ? ' xeplr-factory-feed-error' : ''}`} role={note.kind === 'error' ? 'alert' : 'status'}>{note.text}</div>}
    </div>
  )
}

function EventRow({ entry }) {
  return (
    <div className="xeplr-factory-feed-event">
      <span className="xeplr-factory-feed-dot" aria-hidden="true" />
      <span className="xeplr-factory-feed-event-text">
        {entry.text}
        {entry.author && <> · {entry.author.name}</>}
        {entry.sub && <> · {entry.sub}</>}
      </span>
      {entry.at && <span className="xeplr-factory-feed-at">{entry.at}</span>}
    </div>
  )
}

/**
 * A picture as a thumbnail; anything else as a chip. A picture or a PDF opens
 * in the viewer; anything else downloads (the viewer's `open` decides).
 * A badge ("✓ Final") marks it; quiet dims one that no longer counts.
 */
function Attachment({ file, readFile, onOpen }) {
  const name = file.name || fileName(file.path)
  const picture = fileViewKind(file.path) === 'image'
  const preview = useFilePreview(picture ? file.path : null, readFile)
  const kind = fileViewKind(file.name || file.path) || fileViewKind(file.path)
  const look = `${file.quiet ? ' xeplr-factory-feed-file--quiet' : ''}${file.badge ? ' xeplr-factory-feed-file--badged' : ''}`
  const badge = file.badge ? <span className="xeplr-factory-feed-file-badge">{file.badge}</span> : null
  if (picture && preview.url) {
    return (
      <button type="button" className={`xeplr-factory-feed-thumb${look}`} onClick={onOpen} title={`Open ${name}`} disabled={!readFile}>
        <img src={preview.url} alt={name} />
        {badge}
      </button>
    )
  }
  return (
    <button type="button" className={`xeplr-factory-feed-file${look}`} onClick={onOpen} disabled={!readFile} title={kind ? 'Open' : 'Download'}>
      <span aria-hidden="true">{kind === 'pdf' ? '📄' : kind === 'image' ? '🖼' : '📎'}</span> {name}{badge}
    </button>
  )
}

function Compose({ node, compose }) {
  const input = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [fileError, setFileError] = useState(null)
  const picker = compose.fileRules ? filePicker(compose.fileRules) : null
  const choose = async (e) => {
    const chosen = Array.from(e.target.files || [])
    e.target.value = ''
    if (!chosen.length || !compose.upload) return
    setFileError(null)
    // With several, each chosen file is stored in turn, up to what the form takes.
    const room = compose.several ? (compose.maxFiles ? Math.max(compose.maxFiles - compose.files.length, 0) : chosen.length) : 1
    if (chosen.length > room) setFileError(compose.several ? `At most ${compose.maxFiles} files — the first ${room} were added` : 'One file per comment here')
    setUploading(true)
    try { for (const file of chosen.slice(0, room)) await compose.upload(file) } catch (err) { setFileError(err.message || 'Could not attach') } finally { setUploading(false) }
  }
  const busy = compose.posting || uploading
  const id = `xeplr-factory-feed-${node.id}`
  return (
    <div className="xeplr-factory-feed-compose">
      <textarea
        id={id}
        className="xeplr-factory-feed-input"
        rows={2}
        placeholder={compose.placeholder}
        aria-label={compose.placeholder}
        value={compose.text}
        disabled={compose.posting}
        onChange={(e) => compose.setText(e.target.value)}
        // Ctrl/⌘ + Enter posts; Enter alone is a new line.
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); compose.post() } }}
      />
      <div className="xeplr-factory-feed-compose-bar">
        {compose.upload && (
          <>
            <input ref={input} type="file" hidden multiple={compose.several || undefined} accept={picker ? picker.accept : undefined} capture={picker ? picker.capture : undefined} onChange={choose} />
            {compose.files.map((f) => (
              <span key={f.path} className="xeplr-factory-feed-file xeplr-factory-feed-file--chosen">
                {f.name || fileName(f.path)}
                <button type="button" className="xeplr-factory-feed-unattach" aria-label={`Remove ${f.name || fileName(f.path)}`} onClick={() => compose.removeFile(f.path)} disabled={busy}>×</button>
              </span>
            ))}
            {(!compose.full || uploading) && (
              <button type="button" className="xeplr-factory-secondary" onClick={() => input.current && input.current.click()} disabled={busy}>
                {uploading ? 'Attaching…' : compose.files.length ? (compose.several ? 'Add more' : 'Change') : compose.several ? 'Attach files' : 'Attach'}
              </button>
            )}
          </>
        )}
        {(compose.error || fileError) && <span className="xeplr-factory-feed-error" role="alert">{compose.error || fileError}</span>}
        <button type="button" className="xeplr-factory-primary xeplr-factory-feed-post" onClick={() => compose.post()} disabled={busy}>
          {compose.posting ? 'Posting…' : compose.button}
        </button>
      </div>
    </div>
  )
}
