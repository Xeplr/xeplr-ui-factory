import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { makeReader } from '../webScan.js'

// THE CAMERA, ON THE WEB — a sheet over the page: the back camera's picture,
// a box to hold the code in, the field's name, what the last scan did, and
// Done. It reads a few times a second (webScan.js makeReader) and closes with
// the first code it reads — the field opens it again for the next.
//
//   scanCodeOnWeb({ title, note, many }) → the code, or null (Done / Cancel / Escape)
//
// What host.scanCode is in the native app, for a browser: an iPhone's Home
// Screen app or Safari, Chrome on Android, a laptop's camera.

const READ_EVERY_MS = 180

/** Open the camera sheet; resolves with the code read, or null. Rejects when the camera cannot be opened. */
export function scanCodeOnWeb({ title, note, many } = {}) {
  return new Promise((resolve, reject) => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    let done = false
    const finish = (fn, v) => {
      if (done) return
      done = true
      setTimeout(() => { root.unmount(); host.remove() }, 0)
      fn(v)
    }
    root.render(<ScanSheet title={title} note={note} many={many}
      onCode={(code) => finish(resolve, code)} onClose={() => finish(resolve, null)} onFail={(err) => finish(reject, err)} />)
  })
}

function ScanSheet({ title, note, many, onCode, onClose, onFail }) {
  const video = useRef(null)
  const [starting, setStarting] = useState(true)

  useEffect(() => {
    let stream = null
    let timer = null
    let live = true
    const stop = () => { live = false; clearTimeout(timer); if (stream) stream.getTracks().forEach((t) => t.stop()) }
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        if (!live) { stop(); return }
        const v = video.current
        v.srcObject = stream
        v.setAttribute('playsinline', 'true')   // iPhone: in the sheet, not full screen
        await v.play()
        const reader = await makeReader()
        if (!live) return
        setStarting(false)
        const tick = async () => {
          if (!live) return
          let code = null
          try { code = await reader.read(v) } catch (e) { code = null }
          if (!live) return
          if (code) { stop(); onCode(code); return }
          timer = setTimeout(tick, READ_EVERY_MS)
        }
        tick()
      } catch (err) {
        stop()
        const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')
        onFail(new Error(denied ? 'The camera is not allowed for this site — allow it in the browser or phone settings, then try again' : `Could not open the camera${err && err.message ? ` — ${err.message}` : ''}`))
      }
    })()
    const onKey = (e) => { if (e.key === 'Escape') { stop(); onClose() } }
    document.addEventListener('keydown', onKey)
    return () => { stop(); document.removeEventListener('keydown', onKey) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="xeplr-factory-scan" role="dialog" aria-modal="true" aria-label={title || 'Scan'}>
      <video ref={video} className="xeplr-factory-scan-video" muted playsInline />
      <div className="xeplr-factory-scan-frame" aria-hidden="true" />
      <div className="xeplr-factory-scan-top">
        <strong>{title || 'Scan'}</strong>
        <span>{starting ? 'Opening the camera…' : 'Hold the code inside the box'}</span>
        {note && <span className="xeplr-factory-scan-note" role="status">{note}</span>}
      </div>
      <div className="xeplr-factory-scan-bottom">
        <button type="button" className="xeplr-factory-primary" onClick={onClose}>{many ? 'Done' : 'Cancel'}</button>
      </div>
    </div>
  )
}
