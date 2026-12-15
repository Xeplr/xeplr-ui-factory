import { useEffect } from 'react'

// A FILE OPENED IN THE APP, DRAWN — the picture or the PDF over the page,
// its name, ‹ › to the files beside it, Download and ×. Esc closes, the
// arrow keys step. Presentation only: `viewer` is useFileViewer's answer.

export default function FileViewer({ viewer }) {
  const open = Boolean(viewer && viewer.file)
  useEffect(() => {
    if (!open) return undefined
    const key = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); viewer.close() }
      else if (e.key === 'ArrowRight' && viewer.count > 1) viewer.next()
      else if (e.key === 'ArrowLeft' && viewer.count > 1) viewer.prev()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [open, viewer])
  if (!open) return null
  return (
    <div className="xeplr-factory-viewer" role="dialog" aria-modal="true" aria-label={viewer.name}
         onMouseDown={(e) => { if (e.target === e.currentTarget) viewer.close() }}>
      <header className="xeplr-factory-viewer-head">
        <span className="xeplr-factory-viewer-name" title={viewer.name}>{viewer.name}</span>
        {viewer.count > 1 && <span className="xeplr-factory-viewer-count">{viewer.index + 1} of {viewer.count}</span>}
        <span className="xeplr-factory-viewer-spacer" />
        <button type="button" className="xeplr-factory-viewer-btn" onClick={viewer.download}>Download</button>
        <button type="button" className="xeplr-factory-viewer-btn xeplr-factory-viewer-x" aria-label="Close" onClick={viewer.close}>×</button>
      </header>
      <div className="xeplr-factory-viewer-body" onMouseDown={(e) => { if (e.target === e.currentTarget) viewer.close() }}>
        {viewer.count > 1 && <button type="button" className="xeplr-factory-viewer-step xeplr-factory-viewer-prev" aria-label="Previous file" onClick={viewer.prev}>‹</button>}
        {viewer.loading && <span className="xeplr-factory-viewer-note">Opening…</span>}
        {viewer.failed && <span className="xeplr-factory-viewer-note">Could not open this file. <button type="button" className="xeplr-factory-viewer-btn" onClick={viewer.download}>Download it</button></span>}
        {viewer.url && viewer.kind === 'image' && <img className="xeplr-factory-viewer-img" src={viewer.url} alt={viewer.name} />}
        {viewer.url && viewer.kind === 'pdf' && <iframe className="xeplr-factory-viewer-pdf" src={viewer.url} title={viewer.name} />}
        {viewer.count > 1 && <button type="button" className="xeplr-factory-viewer-step xeplr-factory-viewer-next" aria-label="Next file" onClick={viewer.next}>›</button>}
      </div>
    </div>
  )
}
