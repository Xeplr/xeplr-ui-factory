import { useCallback, useEffect, useRef, useState } from 'react'
import { fileViewKind } from './feed.js'
import { fileLabel } from './values.js'

// A FILE, OPENED IN THE APP — a picture or a PDF shown over the page, with
// the files beside it a step away (‹ ›) and Download. Stored files come back
// only through the host's signed fetch (`readFile`), so the bytes are fetched
// and shown from a local object URL, released when the file changes or the
// viewer closes. A file that is neither a picture nor a PDF is downloaded
// instead of opened. No JSX: the web's FileViewer, or any design, draws it.

/** Saves a Blob under a name, the browser's way. */
export function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * @param readFile async (path) → Blob
 * @returns {{ open(files, index), close, next, prev, download, file, kind, url, loading, failed, index, count }}
 *          file is null while closed
 */
export function useFileViewer(readFile) {
  const [list, setList] = useState(null)   // { files, index }
  const [shown, setShown] = useState({ url: null, loading: false, failed: false })
  const readRef = useRef(readFile); readRef.current = readFile
  const file = list ? list.files[list.index] : null
  const kind = file ? fileViewKind(file.name || file.path) || fileViewKind(file.path) : null

  useEffect(() => {
    if (!file || !kind || !readRef.current) { setShown({ url: null, loading: false, failed: Boolean(file && !readRef.current) }); return undefined }
    let gone = false
    let url = null
    setShown({ url: null, loading: true, failed: false })
    Promise.resolve()
      .then(() => readRef.current(file.path))
      .then((blob) => {
        if (gone) return
        // A PDF must be typed as one, or the frame offers it as a download.
        const typed = kind === 'pdf' && blob.type !== 'application/pdf' ? new Blob([blob], { type: 'application/pdf' }) : blob
        url = URL.createObjectURL(typed)
        setShown({ url, loading: false, failed: false })
      })
      .catch(() => { if (!gone) setShown({ url: null, loading: false, failed: true }) })
    return () => { gone = true; if (url) URL.revokeObjectURL(url) }
  }, [file && file.path, kind]) // eslint-disable-line react-hooks/exhaustive-deps

  const download = useCallback(async (f) => {
    const target = f || file
    if (!target || !readRef.current) return false
    try { saveBlob(await readRef.current(target.path), target.name || fileLabel(target.path)); return true } catch (err) { return false }
  }, [file])

  // A picture or PDF opens here, with the other pictures and PDFs beside it
  // (‹ ›); anything else downloads straight away.
  const open = useCallback((files, index = 0) => {
    const at = (files || [])[index]
    if (!at || !at.path) return
    const viewable = (f) => Boolean(f && f.path && (fileViewKind(f.name || f.path) || fileViewKind(f.path)))
    if (!viewable(at)) { download(at); return }
    const shown = files.filter(viewable)
    setList({ files: shown, index: shown.indexOf(at) })
  }, [download])

  const step = (by) => setList((l) => (l ? { ...l, index: (l.index + by + l.files.length) % l.files.length } : l))
  return {
    open,
    close: () => setList(null),
    next: () => step(1),
    prev: () => step(-1),
    download: () => download(),
    file,
    name: file ? file.name || fileLabel(file.path) : null,
    kind,
    url: shown.url,
    loading: shown.loading,
    failed: shown.failed,
    index: list ? list.index : 0,
    count: list ? list.files.length : 0
  }
}
