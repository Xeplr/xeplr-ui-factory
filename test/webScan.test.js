// SCANNING ON THE WEB (webScan.js) — whether a page may open a camera, how a
// frame is read (the browser's BarcodeDetector, else ZXing), and the steps a
// scanning field takes: scan, look up, take — and again for several.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { webScanSupported, makeReader, scanLoop, SCAN_FORMATS } from '../src/webScan.js'

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

console.log('whether a page may open a camera')
{
  const cam = { mediaDevices: { getUserMedia: () => {} } }
  check('a secure page with getUserMedia: yes', webScanSupported({ window: { isSecureContext: true }, navigator: cam }))
  check('http (not localhost): no — browsers refuse the camera', !webScanSupported({ window: { isSecureContext: false }, navigator: cam }))
  check('no camera API: no', !webScanSupported({ window: { isSecureContext: true }, navigator: {} }))
  check('no browser at all (a test, a server): no', !webScanSupported({ window: null, navigator: null }) && !webScanSupported())
}

console.log('\nhow a frame is read')
{
  let made = null
  class Detector {
    constructor(o) { made = o }
    static async getSupportedFormats() { return ['ean_13', 'qr_code', 'aztec'] }
    async detect() { return [{ rawValue: 2000000000017 }] }
  }
  const r = await makeReader({ window: { BarcodeDetector: Detector } }, () => { throw new Error('ZXing must not load') })
  check('the browser\'s own detector where it has one, for the formats both know', r.name === 'BarcodeDetector' && same(made, { formats: ['ean_13', 'qr_code'] }))
  check('...a code read is text', (await r.read({})) === '2000000000017')
  class Blind { static async getSupportedFormats() { return ['ean_13'] } async detect() { return [] } }
  check('...nothing in the frame: null', (await (await makeReader({ window: { BarcodeDetector: Blind } })).read({})) === null)
  check('it reads product barcodes, rack labels and QR codes', ['ean_13', 'code_128', 'qr_code'].every((f) => SCAN_FORMATS.includes(f)))

  // Safari: no detector — ZXing, loaded when the camera first opens.
  let loaded = 0
  let hints = null
  const frames = ['', 'RK-12']
  const zx = {
    DecodeHintType: { POSSIBLE_FORMATS: 'formats', TRY_HARDER: 'harder' },
    BarcodeFormat: { EAN_13: 1, EAN_8: 2, UPC_A: 3, UPC_E: 4, CODE_128: 5, CODE_39: 6, QR_CODE: 7, DATA_MATRIX: 8 },
    MultiFormatReader: class { setHints(h) { hints = h } decodeWithState() { const t = frames.shift(); if (!t) throw new Error('NotFound'); return { getText: () => t } } reset() {} },
    HTMLCanvasElementLuminanceSource: class {},
    BinaryBitmap: class {},
    HybridBinarizer: class {}
  }
  const canvas = { getContext: () => ({ drawImage: () => {} }) }
  const env = { window: { document: { createElement: () => canvas } } }
  const z = await makeReader(env, async () => { loaded++; return zx })
  check('no detector (an iPhone): ZXing, loaded once', z.name === 'ZXing' && loaded === 1)
  check('...told the same formats, and to try harder', same(hints.get('formats'), [1, 2, 3, 4, 5, 6, 7, 8]) && hints.get('harder') === true)
  check('...a video not playing yet: nothing read', (await z.read({ videoWidth: 0, videoHeight: 0 })) === null)
  const video = { videoWidth: 640, videoHeight: 480 }
  check('...a frame with no code: null, and it reads the next', (await z.read(video)) === null && (await z.read(video)) === 'RK-12')
  class Broken { constructor() { throw new Error('no') } static async getSupportedFormats() { return ['ean_13'] } }
  check('a detector that fails to start: ZXing instead', (await makeReader({ window: { BarcodeDetector: Broken, document: env.window.document } }, async () => zx)).name === 'ZXing')
}

console.log('\nscan, look up, take — and again for several')
{
  const run = async (codes, o = {}) => {
    const said = []
    const asked = []
    const taken = []
    await scanLoop({
      scanCode: async (a) => { asked.push(a); const c = codes.shift(); if (c instanceof Error) throw c; return c },
      lookup: async (code) => (code === 'boom' ? Promise.reject(new Error('Server down')) : [{ value: 'v-' + code, code }]),
      match: (list, code) => (code.startsWith('x') ? null : list.find((s) => s.code === code)),
      take: (hit) => { taken.push(hit.value); return `Added ${hit.value}` },
      say: (s) => said.push(s), miss: (code) => `Nothing has ${code}`, title: 'Products', ...o
    })
    return { said, asked, taken }
  }
  let r = await run(['111'])
  check('one value: scanned once, taken, said', same(r.taken, ['v-111']) && same(r.said, [{ text: 'Added v-111', bad: false }]) && r.asked.length === 1)
  check('...the camera is told the field\'s name, one code', same(r.asked[0], { title: 'Products', note: null, many: false }))
  r = await run(['111', ' 222 ', null], { many: true })
  check('several: again after each, showing what the last did, until Done', same(r.taken, ['v-111', 'v-222']) && r.asked.length === 3 && r.asked[1].note === 'Added v-111' && r.asked[2].many === true)
  let n = 0
  r = await run(['1', '2', '3'], { many: true, full: () => ++n >= 2 })
  check('several: stops once the field is full', same(r.taken, ['v-1', 'v-2']))
  r = await run(['x9', '5'], { many: true })
  check('a code nothing has: stops, saying so', same(r.taken, []) && same(r.said, [{ text: 'Nothing has x9', bad: true }]))
  r = await run(['boom'])
  check('the lookup fails: says why', same(r.said, [{ text: 'Server down', bad: true }]))
  r = await run([new Error('The camera is not allowed')])
  check('the camera cannot open: says why', same(r.said, [{ text: 'The camera is not allowed', bad: true }]))
  r = await run([''])
  check('closed without a code: nothing taken, nothing said', same(r.taken, []) && same(r.said, []))
  r = await run([{}].map(() => { const e = new Error(''); return e }))
  check('...an error with no words: a plain sentence', r.said[0].text === 'Could not open the camera')
  const plain = await (async () => { const said = []; await scanLoop({ scanCode: async () => 'c', lookup: async () => { throw {} }, match: () => null, take: () => '', say: (s) => said.push(s), miss: () => '' }); return said })()
  check('...a lookup error with no words: a plain sentence, and the default title', plain[0].text === 'Could not look the code up')
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
