import { useEffect, useRef } from 'react'

// THE PANEL BESIDE A LIST (a list's openIn: 'side'): the open row's screen,
// read on the right while the list stays usable on the left. Its own scroll;
// × or Escape closes it. On a phone (factory.css, below 640px) it is the full
// screen, its × the way back. Closing is the host's onClose, which asks
// before dropping unsaved changes (FactoryScreen in pages.jsx).
// Presentation only — what is open and what closing does arrive as props.

export default function ScreenSide({ title, onClose, children }) {
  const panelRef = useRef(null)
  const closeRef = useRef(onClose); closeRef.current = onClose

  useEffect(() => {
    // Focus moves in when it opens (not on every row switched to), and back
    // to the row that opened it when it closes.
    const opener = typeof document !== 'undefined' ? document.activeElement : null
    panelRef.current?.focus({ preventScroll: true })
    function onKey(e) {
      if (e.key !== 'Escape') return
      // A popup or a file viewer over it closes first; of two panels, the inner one.
      if (document.querySelector('[aria-modal="true"]')) return
      const open = document.querySelectorAll('.xeplr-factory-side')
      if (open.length && open[open.length - 1] !== panelRef.current) return
      closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true })
    }
  }, [])

  return (
    <aside ref={panelRef} className="xeplr-factory-side" aria-label={title} tabIndex={-1}>
      <header className="xeplr-factory-side-head">
        <span className="xeplr-factory-side-title">{title}</span>
        <button type="button" className="xeplr-factory-side-close" onClick={onClose} aria-label="Close">×</button>
      </header>
      <div className="xeplr-factory-side-body">{children}</div>
    </aside>
  )
}
