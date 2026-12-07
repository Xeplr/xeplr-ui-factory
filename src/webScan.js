// SCANNING ON THE WEB — the camera of a phone (an iPhone's PWA, Chrome on
// Android) or a laptop reading a barcode or QR code, for a field with
// `scan: true`: what the native app does with host.scanCode, in a browser.
//
//   webScanSupported(env)   whether this page may open a camera at all (a
//                           secure page — https or localhost — with getUserMedia)
//   SCAN_FORMATS            what it reads: product barcodes (EAN-13/8, UPC-A/E),
//                           Code 128 / 39 (rack labels, AWBs), QR, Data Matrix
//   makeReader(env)         how it reads: the browser's own BarcodeDetector where
//                           it has one (Chrome, Android), else ZXing — loaded only
//                           when the camera first opens (Safari has no detector)
//   scanLoop(o)             Scan → look the code up → take it → again (several),
//                           the same steps on every renderer
//
// The camera sheet itself is designs/WebScanner.jsx (scanCodeOnWeb).

export const SCAN_FORMATS = Object.freeze(['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code', 'data_matrix'])

// The same formats by ZXing's names (BarcodeFormat).
const ZXING_FORMATS = ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E', 'CODE_128', 'CODE_39', 'QR_CODE', 'DATA_MATRIX']

/** Whether this page may open a camera: a secure page with getUserMedia. `env` is for tests: { window, navigator }. */
export function webScanSupported(env) {
  const win = (env && env.window) || (typeof window !== 'undefined' ? window : null)
  const nav = (env && env.navigator) || (typeof navigator !== 'undefined' ? navigator : null)
  if (!win || !nav) return false
  return Boolean(win.isSecureContext && nav.mediaDevices && typeof nav.mediaDevices.getUserMedia === 'function')
}

/**
 * A reader for frames of a <video>: { name, read(video) → the code | null }.
 * The browser's BarcodeDetector when it has one that reads these formats;
 * otherwise ZXing (`loadZxing` — a dynamic import, so a page that never scans
 * never downloads it).
 */
export async function makeReader(env, loadZxing) {
  const win = (env && env.window) || (typeof window !== 'undefined' ? window : {})
  const Detector = win.BarcodeDetector
  if (Detector) {
    try {
      const supported = typeof Detector.getSupportedFormats === 'function' ? await Detector.getSupportedFormats() : SCAN_FORMATS
      const formats = SCAN_FORMATS.filter((f) => supported.includes(f))
      if (formats.length) {
        const detector = new Detector({ formats })
        return {
          name: 'BarcodeDetector',
          read: async (video) => {
            const found = await detector.detect(video)
            return found && found.length && found[0].rawValue ? String(found[0].rawValue) : null
          }
        }
      }
    } catch (e) { /* no usable detector: ZXing below */ }
  }
  const zx = await (loadZxing || (() => import('@zxing/library')))()
  const hints = new Map([[zx.DecodeHintType.POSSIBLE_FORMATS, ZXING_FORMATS.map((f) => zx.BarcodeFormat[f])], [zx.DecodeHintType.TRY_HARDER, true]])
  const reader = new zx.MultiFormatReader()
  reader.setHints(hints)
  let canvas = null
  return {
    name: 'ZXing',
    read: async (video) => {
      const w = video.videoWidth, h = video.videoHeight
      if (!w || !h) return null
      canvas = canvas || win.document.createElement('canvas')
      canvas.width = w; canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      ctx.drawImage(video, 0, 0, w, h)
      const source = new zx.HTMLCanvasElementLuminanceSource(canvas)
      try {
        return String(reader.decodeWithState(new zx.BinaryBitmap(new zx.HybridBinarizer(source))).getText())
      } catch (e) {
        return null   // nothing in this frame
      } finally {
        reader.reset()
      }
    }
  }
}

/**
 * SCAN, LOOK UP, TAKE — and again, for a field of several. The camera opens
 * (`scanCode({ title, note, many })` → the code, or null when the person is
 * done); the code is looked up as if typed (`lookup(code)` → suggestions) and
 * the one whose `code` it is (`match`) is taken (`take(hit)` → what to say,
 * e.g. "Added Vase"). One value: once. Several (`many`): the camera opens
 * again, showing what the last scan did, until Done or `full()`.
 * A code nothing has stops it, saying so (`miss(code)`).
 * `say({ text, bad })` is told each result. Resolves when it stops.
 */
export async function scanLoop({ scanCode, lookup, match, take, say, miss, title, many, full }) {
  let note = null
  for (;;) {
    let code
    try { code = await scanCode({ title: title || 'Scan', note, many: Boolean(many) }) } catch (err) { say({ text: (err && err.message) || 'Could not open the camera', bad: true }); return }
    code = String(code || '').trim()
    if (!code) return
    let hit
    try { hit = match(await lookup(code), code) } catch (err) { say({ text: (err && err.message) || 'Could not look the code up', bad: true }); return }
    if (!hit) { say({ text: miss(code), bad: true }); return }
    note = take(hit)
    say({ text: note, bad: false })
    if (!many || (full && full())) return
  }
}
