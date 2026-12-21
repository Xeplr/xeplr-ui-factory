// A FILE A FUNCTION WROTE — a list's Download (props.download): the server
// answers { filename, contentType, base64 }; on the web it is saved through a
// link the page clicks, on a phone through the host's saveFile.

/** The answer as bytes: { filename, contentType, bytes } — or null when it is not one. */
export function downloadOf(out) {
  if (!out || typeof out !== 'object' || typeof out.base64 !== 'string' || !out.base64) return null
  const name = String(out.filename || 'download').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').slice(0, 120) || 'download'
  const bin = typeof atob === 'function' ? atob(out.base64) : ''
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { filename: name, contentType: String(out.contentType || 'application/octet-stream'), bytes }
}

/** Saves it: the host's saveFile when given (a phone), else the browser's own download. */
export async function saveDownload(file, saveFile) {
  if (!file) throw new Error('The download came back empty')
  if (typeof saveFile === 'function') return saveFile(file)
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) throw new Error('This device cannot save the file')
  const url = URL.createObjectURL(new Blob([file.bytes], { type: file.contentType }))
  const a = document.createElement('a')
  a.href = url
  a.download = file.filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  return true
}

/** What a Download asks the server for: the same search, chip, dropdowns, card and days as the rows. */
export function downloadQuery(doc, node, { q, filter, pick, kpi, range } = {}) {
  const kpis = Array.isArray(node.props.kpis) ? node.props.kpis : []
  return {
    screen: doc.id, node: node.id, q: q || '', filter: filter || undefined,
    pick: node.props.pick && pick ? pick : undefined,
    kpi: kpis.some((k) => k.key === kpi) ? kpi : undefined,
    from: range && range.from ? range.from : undefined, to: range && range.to ? range.to : undefined
  }
}
