// A RECORDER — a recorded session (recorder.js, useRecorder.js): what a screen
// may say, the checks before the start, the session step by step, the video
// sent in order whatever the network does, and the whole controller driven
// with a fake camera, recorder, screen and clock.
//
// Plain script: prints its checks, exits non-zero on failure. No framework.
import { createElement } from 'react'
import { create, act } from 'react-test-renderer'
import {
  validateDocument, createScreen, addControl, setNodeProperty, CONTROLS, nodeFunctions,
  recorderSettings, questionsOf, sessionSeconds, environmentProblems, cameraProblem, pickMimeType,
  initialSession, sessionStep, secondsLeft, createChunkQueue, RECORDER_DEFAULTS, THINK_SECONDS, ANSWER_SECONDS,
  cameraConstraints, recordingOptions, VIDEO_HEIGHT, VIDEO_BITS, UPLOAD_LINK_EVENT, uploadLinkOf, sendsWhole,
  UPLOAD_RETRY_SECONDS, keepsUnsent
} from '../src/model.js'
import { useRecorder } from '../src/useRecorder.js'
import { useFactoryScreen } from '../src/useFactoryScreen.js'

globalThis.IS_REACT_ACT_ENVIRONMENT = true

const results = []
const check = (name, cond, detail) => { results.push([name, cond]); console.log((cond ? '  ok   ' : '  FAIL ') + name + (!cond && detail ? ' — ' + detail : '')) }
const errs = (doc) => validateDocument(doc).errors.map((e) => `${e.path}: ${e.message}`)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

function screenWith(props, count = 1) {
  let doc = createScreen({ id: 'interview_session', name: 'Interview' })
  for (let i = 0; i < count; i++) {
    const added = addControl(doc, 'recorder')
    doc = added.document
    Object.entries(props || {}).forEach(([k, v]) => { doc = setNodeProperty(doc, added.node.id, 'props.' + k, v) })
  }
  return doc
}

console.log('what a screen may say')
{
  check('a recorder is in the palette, and is not a field', CONTROLS.recorder && CONTROLS.recorder.input === false)
  const good = screenWith({ title: 'Your interview', intro: 'Speak clearly.', singleScreen: true, fullScreen: true, onLeave: 'end', chunkSeconds: 4, maxMinutes: 45, microphone: true })
  check('every setting given: a screen', errs(good).length === 0, errs(good).join('; '))
  check('no settings at all: a screen', errs(screenWith({})).length === 0, errs(screenWith({})).join('; '))
  check('onLeave is log or end', errs(screenWith({ onLeave: 'pause' })).some((e) => /onLeave: must be one of: log, end/.test(e)))
  check('chunkSeconds 2 to 30, whole', errs(screenWith({ chunkSeconds: 1 })).some((e) => /chunkSeconds/.test(e)) && errs(screenWith({ chunkSeconds: 2.5 })).some((e) => /chunkSeconds/.test(e)))
  check('maxMinutes 1 to 240', errs(screenWith({ maxMinutes: 500 })).some((e) => /maxMinutes/.test(e)))
  check('the switches are true or false', errs(screenWith({ singleScreen: 'yes' })).some((e) => /singleScreen: must be true or false/.test(e)))
  check('texts are strings', errs(screenWith({ intro: 4 })).some((e) => /intro: must be a string/.test(e)))
  check('one recorder to a screen', errs(screenWith({}, 2)).some((e) => /a screen holds one recorder/.test(e)))
  check('it names no function — the questions are the app\'s', nodeFunctions(good).length === 0)
  check('it adds no column (not an input)', !CONTROLS.recorder.valueType)
}

console.log('\nsettings and questions')
{
  check('nothing said: the defaults', same(recorderSettings({}), { ...RECORDER_DEFAULTS }))
  const s = recorderSettings({ onLeave: 'nope', chunkSeconds: 99, singleScreen: false, title: '  ' })
  check('a bad value falls back; a good one is kept', s.onLeave === 'log' && s.chunkSeconds === 5 && s.singleScreen === false && s.title === '')
  const qs = questionsOf({ questions: [
    { id: 'q1', text: 'Tell us about yourself', thinkSeconds: 10, answerSeconds: 60 },
    { text: '  ' },
    { id: 7, text: 'Why this role?' },
    { id: 'q3', text: 'Long one', thinkSeconds: 9999, answerSeconds: 1 },
    null
  ] })
  check('empty questions dropped, order kept', same(qs.map((q) => q.id), ['q1', '7', 'q3']))
  check('missing times: the defaults', qs[1].thinkSeconds === THINK_SECONDS.default && qs[1].answerSeconds === ANSWER_SECONDS.default)
  check('times clamped', qs[2].thinkSeconds === THINK_SECONDS.max && qs[2].answerSeconds === ANSWER_SECONDS.min)
  check('no session: no questions', same(questionsOf(undefined), []))
  check('how long at most', sessionSeconds(qs) === 70 + 150 + 610)
}

console.log('\nthe checks before the start')
{
  const ok = { secure: true, getUserMedia: true, mediaRecorder: true, isExtended: false, fullscreen: true, touchOnly: false }
  const codes = (env, props) => environmentProblems(env, recorderSettings(props || {})).map((p) => p.code)
  check('Chrome, one screen: nothing in the way', codes(ok).length === 0)
  check('two screens: refused', same(codes({ ...ok, isExtended: true }), ['second-screen']))
  check('a browser that cannot tell (Firefox, Safari): asked for Chrome or Edge', same(codes({ ...ok, isExtended: undefined }), ['browser']))
  check('...unless one screen is not enforced', codes({ ...ok, isExtended: undefined }, { singleScreen: false }).length === 0)
  check('no recording: unsupported', codes({ ...ok, mediaRecorder: false }).includes('unsupported'))
  check('not https: insecure', codes({ ...ok, secure: false }).includes('insecure'))
  check('a phone: told to use a computer', codes({ ...ok, touchOnly: true }).includes('phone'))
  check('no full screen, when enforced', codes({ ...ok, fullscreen: false }).includes('fullscreen') && !codes({ ...ok, fullscreen: false }, { fullScreen: false }).includes('fullscreen'))
  check('the same words never twice', environmentProblems({ ...ok, mediaRecorder: false, isExtended: undefined }, recorderSettings({})).length === 2)
  check('camera blocked: says how to allow it', /Allow both/.test(cameraProblem({ name: 'NotAllowedError' })))
  check('camera busy: says to close the other app', /in use/.test(cameraProblem({ name: 'NotReadableError' })))
  check('the best container this browser records', pickMimeType((t) => t === 'video/webm') === 'video/webm' && pickMimeType(() => false) === '' && pickMimeType(null) === '')
}

console.log('\nthe session, step by step')
{
  const qs = questionsOf({ questions: [{ id: 'a', text: 'A', thinkSeconds: 5, answerSeconds: 20 }, { id: 'b', text: 'B', thinkSeconds: 0, answerSeconds: 15 }] })
  let s = initialSession(qs)
  check('starts checking', s.phase === 'checking')
  check('a problem blocks', sessionStep(s, { type: 'checked', problems: [{ code: 'x', message: 'x' }] }).phase === 'blocked')
  s = sessionStep(s, { type: 'checked', problems: [] })
  check('no problem: ready', s.phase === 'ready')
  check('Check again from ready goes back to checking', sessionStep(s, { type: 'recheck' }).phase === 'checking')
  s = sessionStep(s, { type: 'begin', at: 1000 })
  check('Start: the first question, thinking', s.phase === 'think' && s.index === 0 && s.startedAt === 1000)
  check('its clock', secondsLeft(s, 1000) === 5 && secondsLeft(s, 3100) === 3 && secondsLeft(s, 99000) === 0)
  s = sessionStep(s, { type: 'answer', at: 2000 })
  check('Start answering: answering, its own clock', s.phase === 'answer' && secondsLeft(s, 2000) === 20)
  s = sessionStep(s, { type: 'next', at: 5000 })
  check('a question with no thinking time goes straight to answering', s.phase === 'answer' && s.index === 1)
  s = sessionStep(s, { type: 'next', at: 6000 })
  check('after the last: finishing, completed', s.phase === 'finishing' && s.endedBy === 'completed')
  check('then done', sessionStep(s, { type: 'finished' }).phase === 'done')
  const running = sessionStep(sessionStep(sessionStep(initialSession(qs), { type: 'checked', problems: [] }), { type: 'begin', at: 0 }), { type: 'answer', at: 0 })
  const ended = sessionStep(running, { type: 'end', endedBy: 'second-screen', at: 10 })
  check('ended early: finishing, and why', ended.phase === 'finishing' && ended.endedBy === 'second-screen')
  check('an unknown reason is "stopped"', sessionStep(running, { type: 'end', endedBy: 'boredom' }).endedBy === 'stopped')
  check('end when not running does nothing', sessionStep(initialSession(qs), { type: 'end', endedBy: 'time-up' }).phase === 'checking')
  check('no questions: cannot begin', sessionStep(sessionStep(initialSession([]), { type: 'checked', problems: [] }), { type: 'begin' }).phase === 'blocked')
}

console.log('\nthe video, sent in order')
{
  const blob = (n) => ({ size: n, n })
  const got = []
  let failNext = 2
  const q = createChunkQueue({
    send: async (b, { seq }) => { if (seq === 1 && failNext-- > 0) throw new Error('offline'); got.push(seq) },
    sleep: async () => {}
  })
  q.push(blob(10)); q.push(blob(20)); q.push(blob(0)); q.push(blob(30))
  await q.drain()
  check('every piece, in order, a failed one tried again', same(got, [0, 1, 2]), JSON.stringify(got))
  check('an empty piece is not sent', q.count === 3)
  check('what was sent, and how often it was retried', q.stats().sent === 3 && q.stats().bytes === 60 && q.stats().retries === 2 && q.stats().lastError === null)

  const order = []
  let release
  const slow = createChunkQueue({ send: (b, { seq }) => new Promise((resolve) => { order.push('start ' + seq); release = () => { order.push('end ' + seq); resolve() } }), sleep: async () => {} })
  slow.push(blob(1)); slow.push(blob(1))
  await Promise.resolve()
  check('one at a time — the second waits for the first', same(order, ['start 0']))
  release(); await new Promise((r) => setTimeout(r, 0)); release(); await slow.drain()
  check('...then the second', same(order, ['start 0', 'end 0', 'start 1', 'end 1']))

  const refused = createChunkQueue({ send: async () => { const e = new Error('This interview link has expired.'); e.fatal = true; throw e }, sleep: async () => {} })
  refused.push(blob(5)); refused.push(blob(5))
  let threw = null
  try { await refused.drain() } catch (e) { threw = e }
  check('a refusal stops the queue and says why', threw && threw.fatal && /expired/.test(threw.message) && refused.stats().fatal)
  refused.push(blob(5))
  check('...and nothing more is queued after it', refused.stats().queued === 2)
}

// ── the controller, with fakes ───────────────────────────────────────────
function fakeTarget() {
  const l = {}
  return {
    addEventListener: (n, f) => { (l[n] = l[n] || []).push(f) },
    removeEventListener: (n, f) => { l[n] = (l[n] || []).filter((x) => x !== f) },
    fire: (n, e) => (l[n] || []).slice().forEach((f) => f(e || { preventDefault() {} })),
    count: (n) => (l[n] || []).length
  }
}

function fakeBrowser({ extended = false } = {}) {
  let clock = 1_000_000
  const timers = []
  const tracks = [Object.assign(fakeTarget(), { kind: 'video', stopped: false, stop() { this.stopped = true } }), Object.assign(fakeTarget(), { kind: 'audio', stopped: false, stop() { this.stopped = true } })]
  const stream = { getTracks: () => tracks }
  const doc = Object.assign(fakeTarget(), {
    hidden: false, fullscreenElement: null,
    documentElement: { requestFullscreen: async () => { doc.fullscreenElement = {}; doc.fire('fullscreenchange') } },
    exitFullscreen: async () => { doc.fullscreenElement = null }
  })
  const screen = Object.assign(fakeTarget(), { isExtended: extended })
  const recorders = []
  const asked = []
  class FakeRecorder {
    constructor(s, opts) { this.stream = s; this.opts = opts; this.state = 'inactive'; recorders.push(this) }
    static isTypeSupported(t) { return t === 'video/webm;codecs=vp8,opus' }
    start(ms) { this.state = 'recording'; this.timeslice = ms }
    emit(size) { this.ondataavailable({ data: { size } }) }
    stop() { this.state = 'inactive'; this.emit(7); if (this.onstop) this.onstop({}) }
  }
  return {
    env: {
      window: Object.assign(fakeTarget(), { isSecureContext: true, matchMedia: () => ({ matches: false }) }),
      document: doc,
      navigator: { maxTouchPoints: 0, mediaDevices: { getUserMedia: async (c) => { asked.push(c); return stream } } },
      screen,
      MediaRecorder: FakeRecorder,
      now: () => clock,
      setInterval: (f) => { timers.push(f); return timers.length },
      clearInterval: (t) => { timers[t - 1] = null }
    },
    advance: (ms) => { clock += ms; timers.forEach((f) => f && f()) },
    doc, screen, tracks, recorders, asked
  }
}

function Probe({ use, out }) { out.current = use(); return null }

async function mount(browser, host, props) {
  const out = { current: null }
  const use = () => useRecorder({ props, recording: host, env: browser.env })
  let r
  await act(async () => { r = create(createElement(Probe, { use, out })) })
  await act(async () => {})
  return { out, unmount: async () => act(async () => { r.unmount() }) }
}

function fakeHost(questions) {
  const calls = { start: [], chunks: [], logs: [], finish: [] }
  return {
    calls,
    host: {
      session: { questions, who: 'Asha Rao' },
      start: async (o) => { calls.start.push(o) },
      sendChunk: async (blob, { seq }) => { calls.chunks.push([seq, blob.size]) },
      log: async (e) => { calls.logs.push(e) },
      finish: async (o) => { calls.finish.push(o) }
    }
  }
}

console.log('\nthe video small from the start: maxHeight and videoBitsPerSecond')
{
  check('both unset by default: what the browser chooses', RECORDER_DEFAULTS.maxHeight === null && RECORDER_DEFAULTS.videoBitsPerSecond === null)
  check('a screen may say both', errs(screenWith({ maxHeight: 720, videoBitsPerSecond: 700000 })).length === 0, errs(screenWith({ maxHeight: 720, videoBitsPerSecond: 700000 })).join('; '))
  check('null means unset, and is allowed', errs(screenWith({ maxHeight: null, videoBitsPerSecond: null })).length === 0)
  check('maxHeight: whole lines, in range', errs(screenWith({ maxHeight: 100 })).some((e) => /maxHeight/.test(e)) && errs(screenWith({ maxHeight: 720.5 })).some((e) => /maxHeight/.test(e)) && errs(screenWith({ maxHeight: VIDEO_HEIGHT.max + 1 })).some((e) => /maxHeight/.test(e)) && errs(screenWith({ maxHeight: '720' })).some((e) => /maxHeight/.test(e)))
  check('videoBitsPerSecond: whole bits per second, in range', errs(screenWith({ videoBitsPerSecond: 5000 })).some((e) => /videoBitsPerSecond/.test(e)) && errs(screenWith({ videoBitsPerSecond: VIDEO_BITS.max + 1 })).some((e) => /videoBitsPerSecond/.test(e)) && errs(screenWith({ videoBitsPerSecond: 7e5 + 0.5 })).some((e) => /videoBitsPerSecond/.test(e)))
  const good = recorderSettings({ maxHeight: 480, videoBitsPerSecond: 500000 })
  check('good values are kept', good.maxHeight === 480 && good.videoBitsPerSecond === 500000)
  const bad = recorderSettings({ maxHeight: 99999, videoBitsPerSecond: -1 })
  check('bad values fall back to unset', bad.maxHeight === null && bad.videoBitsPerSecond === null)
  check('the camera, unset: as before', same(cameraConstraints(recorderSettings({})), { video: true, audio: true }))
  check('the camera, with maxHeight: about that height, never refused', same(cameraConstraints(recorderSettings({ maxHeight: 720 })), { video: { height: { ideal: 720 } }, audio: true }))
  check('the camera, no microphone', same(cameraConstraints(recorderSettings({ microphone: false })), { video: true, audio: false }))
  check('the camera, no settings at all: the defaults', same(cameraConstraints(), { video: true, audio: true }))
  check('the recorder, unset: the container only, as before', same(recordingOptions('video/webm', recorderSettings({})), { mimeType: 'video/webm' }))
  check('the recorder, nothing at all: undefined, as before', recordingOptions('', recorderSettings({})) === undefined && recordingOptions(null) === undefined)
  check('the recorder, with a bitrate', same(recordingOptions('video/webm', recorderSettings({ videoBitsPerSecond: 700000 })), { mimeType: 'video/webm', videoBitsPerSecond: 700000 }))
  check('the recorder, a bitrate and no container', same(recordingOptions('', recorderSettings({ videoBitsPerSecond: 700000 })), { videoBitsPerSecond: 700000 }))
  check('the designer offers both', ['maxHeight', 'videoBitsPerSecond'].every((k) => CONTROLS.recorder.props.includes(k)))
}
{
  const b = fakeBrowser()
  const { host } = fakeHost([{ id: 'q1', text: 'Tell us about yourself', thinkSeconds: 0, answerSeconds: 10 }])
  const m = await mount(b, host, { maxHeight: 720, videoBitsPerSecond: 700000 })
  check('the camera is opened at about 720 lines', same(b.asked[0], { video: { height: { ideal: 720 } }, audio: true }), JSON.stringify(b.asked[0]))
  await act(async () => { await m.out.current.begin() })
  check('it records at 700 kbit/s, in the container this browser has', same(b.recorders[0].opts, { mimeType: 'video/webm;codecs=vp8,opus', videoBitsPerSecond: 700000 }), JSON.stringify(b.recorders[0].opts))
  await m.unmount()
}
{
  const b = fakeBrowser()
  const { host } = fakeHost([{ id: 'q1', text: 'Tell us about yourself', thinkSeconds: 0, answerSeconds: 10 }])
  const m = await mount(b, host, {})
  check('without them: the camera and the recorder as before', same(b.asked[0], { video: true, audio: true }))
  await act(async () => { await m.out.current.begin() })
  check('...and the container only', same(b.recorders[0].opts, { mimeType: 'video/webm;codecs=vp8,opus' }))
  await m.unmount()
}

console.log('\nthe whole session, with a fake camera')
{
  const b = fakeBrowser()
  const { host, calls } = fakeHost([{ id: 'q1', text: 'Tell us about yourself', thinkSeconds: 2, answerSeconds: 3 }, { id: 'q2', text: 'Why us?', thinkSeconds: 0, answerSeconds: 3 }])
  const m = await mount(b, host, { chunkSeconds: 4 })
  check('the checks pass, the camera opens: ready, with a preview', m.out.current.phase === 'ready' && Boolean(m.out.current.stream), m.out.current.phase + ' ' + JSON.stringify(m.out.current.problems))
  check('who it is, from the session', m.out.current.who === 'Asha Rao')
  await act(async () => { await m.out.current.begin() })
  check('Start: full screen, the host told, recording in pieces', Boolean(b.doc.fullscreenElement) && calls.start.length === 1 && b.recorders[0].state === 'recording' && b.recorders[0].timeslice === 4000)
  check('the container this browser records', calls.start[0].mimeType === 'video/webm;codecs=vp8,opus')
  check('the first question, thinking', m.out.current.phase === 'think' && m.out.current.question.id === 'q1' && m.out.current.secondsLeft === 2)
  await act(async () => { b.recorders[0].emit(100); b.recorders[0].emit(120) })
  await act(async () => { b.advance(2100) })
  check('thinking time runs out: answering', m.out.current.phase === 'answer', m.out.current.phase)
  await act(async () => { b.doc.hidden = true; b.doc.fire('visibilitychange'); b.doc.hidden = false; b.doc.fire('visibilitychange') })
  await act(async () => { b.doc.fullscreenElement = null; b.doc.fire('fullscreenchange') })
  check('leaving full screen: the overlay asks to return', m.out.current.away.fullScreen === true)
  await act(async () => { await m.out.current.returnFullScreen() })
  check('...and returning clears it', m.out.current.away.fullScreen === false)
  await act(async () => { m.out.current.next() })
  check('Next: the second question, no thinking time', m.out.current.phase === 'answer' && m.out.current.index === 1)
  await act(async () => { b.recorders[0].emit(90) })
  await act(async () => { m.out.current.next() })
  for (let i = 0; i < 5 && m.out.current.phase !== 'done'; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  check('Finish: every piece sent in order, the last one too', same(calls.chunks, [[0, 100], [1, 120], [2, 90], [3, 7]]), JSON.stringify(calls.chunks))
  check('the host told how many, and that it was completed', calls.finish.length === 1 && calls.finish[0].chunks === 4 && calls.finish[0].endedBy === 'completed')
  check('done', m.out.current.phase === 'done', m.out.current.phase + ' ' + m.out.current.error)
  check('the camera is off and full screen left', b.tracks.every((t) => t.stopped) && !b.doc.fullscreenElement)
  const kinds = calls.logs.map((e) => e.kind)
  check('logged: started, each question, answering, leaving and returning, full screen, ended',
    same(kinds, ['started', 'question', 'answering', 'left-page', 'returned', 'left-full-screen', 'back-full-screen', 'question', 'answering', 'ended']), kinds.join(','))
  check('each entry\'s time is since the start', calls.logs.find((e) => e.kind === 'answering').at >= 2000)
  check('thinking that ran out is not "skipped"', calls.logs.find((e) => e.kind === 'answering').detail.skipped === false)
  check('no watcher left behind', b.doc.count('visibilitychange') === 0 && b.screen.count('change') === 0 && b.env.window.count('beforeunload') === 0)
  await m.unmount()
}

console.log('\nended by a second screen')
{
  const b = fakeBrowser()
  const { host, calls } = fakeHost([{ id: 'q1', text: 'One', thinkSeconds: 0, answerSeconds: 60 }])
  const m = await mount(b, host, {})
  await act(async () => { await m.out.current.begin() })
  await act(async () => { b.screen.isExtended = true; b.screen.fire('change') })
  for (let i = 0; i < 5 && m.out.current.phase !== 'done'; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
  check('the session ends, and the host is told why', calls.finish.length === 1 && calls.finish[0].endedBy === 'second-screen', JSON.stringify(calls.finish))
  check('the video so far is still sent', calls.chunks.length === 1)
  check('logged as second-screen', calls.logs.some((e) => e.kind === 'second-screen'))
  await m.unmount()
}

console.log('\nrefused before the start')
{
  const b = fakeBrowser({ extended: true })
  const { host, calls } = fakeHost([{ id: 'q1', text: 'One' }])
  const m = await mount(b, host, {})
  check('two screens: blocked, saying so', m.out.current.phase === 'blocked' && m.out.current.problems[0].code === 'second-screen')
  await act(async () => { b.screen.isExtended = false; b.screen.fire('change') })
  await act(async () => {})
  check('unplugged: checked again, and ready', m.out.current.phase === 'ready', m.out.current.phase)
  check('nothing was recorded or sent', calls.start.length === 0 && calls.chunks.length === 0)
  await m.unmount()
  check('leaving the page stops the camera', b.tracks.every((t) => t.stopped))
}

console.log('\nstraight to storage: uploadFrom')
{
  check('unset by default: every piece through sendChunk', RECORDER_DEFAULTS.uploadFrom === null && recorderSettings({}).uploadFrom === null)
  check('a screen may name the function', errs(screenWith({ uploadFrom: 'interviewUploadLink' })).length === 0, errs(screenWith({ uploadFrom: 'interviewUploadLink' })).join('; '))
  check('null and blank mean unset', errs(screenWith({ uploadFrom: null })).length === 0 && errs(screenWith({ uploadFrom: '' })).length === 0)
  check('a name that is not a function name is refused', errs(screenWith({ uploadFrom: 'not a name!' })).some((e) => /uploadFrom/.test(e)) && errs(screenWith({ uploadFrom: 42 })).some((e) => /uploadFrom/.test(e)))
  check('the settings keep a good name, drop a bad one', recorderSettings({ uploadFrom: 'interviewUploadLink' }).uploadFrom === 'interviewUploadLink' && recorderSettings({ uploadFrom: 'no way' }).uploadFrom === null)
  const named = nodeFunctions(screenWith({ uploadFrom: 'interviewUploadLink' }))
  check('the function is listed for its event, so publishing checks it is registered', named.some((f) => f.event === UPLOAD_LINK_EVENT && f.name === 'interviewUploadLink' && /props\.uploadFrom$/.test(f.at)), JSON.stringify(named))
  check('the event is "uploadLink"', UPLOAD_LINK_EVENT === 'uploadLink')
  check('the designer offers it, as a function of that event', CONTROLS.recorder.props.includes('uploadFrom') && CONTROLS.recorder.properties.some((g) => g.fields.some((f) => f.path === 'props.uploadFrom' && f.type === 'function' && f.event === 'uploadLink')))
  check('a link: PUT by default, headers as text, the key kept', same(uploadLinkOf({ url: 'https://b.s3.amazonaws.com/k?X-Amz=1', headers: { 'content-type': 'video/webm', n: 3, bad: {} }, key: 'iv/a.webm' }), { url: 'https://b.s3.amazonaws.com/k?X-Amz=1', method: 'PUT', headers: { 'content-type': 'video/webm', n: '3' }, key: 'iv/a.webm' }))
  check('a link: POST allowed, lower case read', uploadLinkOf({ url: 'http://localhost:9000/x', method: 'post' }).method === 'POST')
  check('no usable link: null', uploadLinkOf(null) === null && uploadLinkOf({}) === null && uploadLinkOf({ url: 'javascript:alert(1)' }) === null && uploadLinkOf({ url: 'https://x', method: 'DELETE' }) === null && uploadLinkOf({ url: 'https://a b' }) === null)
  check('sent whole only with uploadFrom AND a host that can ask for the link', sendsWhole(recorderSettings({ uploadFrom: 'f' }), { uploadLink() {} }) && !sendsWhole(recorderSettings({ uploadFrom: 'f' }), {}) && !sendsWhole(recorderSettings({}), { uploadLink() {} }) && !sendsWhole(null, null))
}

class FakeBlob {
  constructor(parts, o) { this.parts = parts; this.type = (o && o.type) || ''; this.size = parts.reduce((n, p) => n + (p.size || 0), 0) }
}
function storage(status) {
  const puts = []
  return { puts, fetch: async (url, init) => { puts.push({ url, method: init.method, headers: init.headers, size: init.body.size, type: init.body.type, parts: init.body.parts.length }); return { ok: status < 400, status } } }
}
async function finishSession(m, b) {
  await act(async () => { b.recorders[0].emit(100); b.recorders[0].emit(120) })
  await act(async () => { m.out.current.next() })
  for (let i = 0; i < 8 && m.out.current.phase !== 'done' && m.out.current.phase !== 'failed'; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
}

{
  const b = fakeBrowser()
  const s3 = storage(200)
  Object.assign(b.env, { Blob: FakeBlob, fetch: s3.fetch })
  const { host, calls } = fakeHost([{ id: 'q1', text: 'One', thinkSeconds: 0, answerSeconds: 60 }])
  const asked = []
  host.uploadLink = async (o) => { asked.push(o); return { url: 'https://bucket.s3.amazonaws.com/iv/asha.webm?X-Amz-Signature=x', method: 'PUT', headers: { 'content-type': 'video/webm' }, key: 'iv/asha.webm' } }
  const m = await mount(b, host, { uploadFrom: 'interviewUploadLink' })
  await act(async () => { await m.out.current.begin() })
  await act(async () => { b.recorders[0].emit(100) })
  check('while recording, no piece goes to the server', calls.chunks.length === 0)
  await finishSession(m, b)
  check('at the end, the link is asked for once, with the video\'s type and size', asked.length === 1 && asked[0].contentType === 'video/webm' && asked[0].bytes === 327, JSON.stringify(asked))
  check('ONE request to the link: the whole video, every piece in order', s3.puts.length === 1 && s3.puts[0].method === 'PUT' && s3.puts[0].size === 327 && s3.puts[0].parts === 4 && s3.puts[0].headers['content-type'] === 'video/webm', JSON.stringify(s3.puts))
  check('still nothing through sendChunk', calls.chunks.length === 0)
  check('the host is told where it went', calls.finish.length === 1 && same(calls.finish[0].uploaded, { key: 'iv/asha.webm', bytes: 327 }) && calls.finish[0].chunks === 4, JSON.stringify(calls.finish))
  check('done', m.out.current.phase === 'done', m.out.current.phase + ' ' + m.out.current.error)
  await m.unmount()
}
{
  const b = fakeBrowser()
  const s3 = storage(403)
  Object.assign(b.env, { Blob: FakeBlob, fetch: s3.fetch })
  const { host, calls } = fakeHost([{ id: 'q1', text: 'One', thinkSeconds: 0, answerSeconds: 60 }])
  host.uploadLink = async () => ({ url: 'https://bucket.s3.amazonaws.com/k?sig=x', key: 'k' })
  const m = await mount(b, host, { uploadFrom: 'interviewUploadLink' })
  await act(async () => { await m.out.current.begin() })
  await finishSession(m, b)
  check('the storage refuses: nothing goes through sendChunk — the video goes only to storage', calls.chunks.length === 0, JSON.stringify(calls.chunks))
  check('...logged as upload-failed, with the reason', calls.logs.some((e) => e.kind === 'upload-failed' && /403/.test(e.detail.reason)))
  check('...the host still told the session ended, with nothing uploaded', calls.finish.length === 1 && calls.finish[0].uploaded === undefined)
  check('...and the session says the video could not be sent', m.out.current.phase === 'failed' && /could not be sent/.test(m.out.current.error), m.out.current.phase + ' ' + m.out.current.error)
  await m.unmount()
}
{
  const b = fakeBrowser()
  Object.assign(b.env, { Blob: FakeBlob, fetch: storage(200).fetch })
  const { host, calls } = fakeHost([{ id: 'q1', text: 'One', thinkSeconds: 0, answerSeconds: 60 }])
  host.uploadLink = async () => ({ url: 'not a link' })
  const m = await mount(b, host, { uploadFrom: 'interviewUploadLink' })
  await act(async () => { await m.out.current.begin() })
  await finishSession(m, b)
  check('a link that cannot be used: not sent anywhere, said so', calls.chunks.length === 0 && calls.logs.some((e) => e.kind === 'upload-failed') && m.out.current.phase === 'failed')
  await m.unmount()
}
{
  const b = fakeBrowser()
  const { host, calls } = fakeHost([{ id: 'q1', text: 'One', thinkSeconds: 0, answerSeconds: 60 }])
  const m = await mount(b, host, { uploadFrom: 'interviewUploadLink' })
  await act(async () => { await m.out.current.begin() })
  await act(async () => { b.recorders[0].emit(100) })
  check('uploadFrom, but a host with no uploadLink: every piece through sendChunk, as before', calls.chunks.length === 1)
  await m.unmount()
}
{
  // On a factory screen: the recorder's host gets uploadLink for this screen and node.
  const doc = screenWith({ uploadFrom: 'interviewUploadLink' })
  const node = doc.nodes.find((n) => n.type === 'recorder')
  const asked = []
  const recording = { session: { questions: [] }, finish: async () => {} }
  const uploadLink = async (o) => { asked.push(o); return { url: 'https://x/y' } }
  const out = { current: null }
  let r
  await act(async () => { r = create(createElement(Probe, { use: () => useFactoryScreen({ document: doc, recording, uploadLink }), out })) })
  const given = out.current.recorderFor(node)
  await given.uploadLink({ contentType: 'video/webm', bytes: 10 })
  check('a factory screen hands the recorder uploadLink, naming this screen and node', typeof given.uploadLink === 'function' && same(asked[0], { contentType: 'video/webm', bytes: 10, screen: doc.id, node: node.id }) && given.session === recording.session, JSON.stringify(asked))
  const plain = screenWith({})
  let r2
  await act(async () => { r2 = create(createElement(Probe, { use: () => useFactoryScreen({ document: plain, recording, uploadLink }), out })) })
  check('...not when the recorder names no uploadFrom: the host\'s recording as it is', out.current.recorderFor(plain.nodes.find((n) => n.type === 'recorder')) === recording)
  const own = { ...recording, uploadLink: async () => ({ url: 'https://own' }) }
  let r3
  await act(async () => { r3 = create(createElement(Probe, { use: () => useFactoryScreen({ document: doc, recording: own, uploadLink }), out })) })
  check('...and a host that brings its own uploadLink keeps it', out.current.recorderFor(node) === own)
  await act(async () => { r.unmount(); r2.unmount(); r3.unmount() })
}

console.log('\nkept until sent: uploadRetrySeconds, resendLabel')
{
  check('off by default: one try, as before', RECORDER_DEFAULTS.uploadRetrySeconds === 0 && recorderSettings({}).uploadRetrySeconds === 0 && !keepsUnsent(recorderSettings({ uploadFrom: 'f' })))
  check('the button reads "Save and send" unless the screen says otherwise', recorderSettings({}).resendLabel === 'Save and send' && recorderSettings({ resendLabel: 'Send again' }).resendLabel === 'Send again')
  check('kept only with uploadFrom AND seconds', keepsUnsent(recorderSettings({ uploadFrom: 'f', uploadRetrySeconds: 180 })) && !keepsUnsent(recorderSettings({ uploadRetrySeconds: 180 })))
  check('a screen may say 180 seconds', errs(screenWith({ uploadFrom: 'f', uploadRetrySeconds: 180, resendLabel: 'Save and send' })).length === 0, errs(screenWith({ uploadFrom: 'f', uploadRetrySeconds: 180 })).join('; '))
  check('out of range or not whole: refused, and the settings fall back', errs(screenWith({ uploadRetrySeconds: UPLOAD_RETRY_SECONDS.max + 1 })).some((e) => /uploadRetrySeconds/.test(e)) && errs(screenWith({ uploadRetrySeconds: 1.5 })).some((e) => /uploadRetrySeconds/.test(e)) && recorderSettings({ uploadRetrySeconds: -3 }).uploadRetrySeconds === 0)
  check('a button text that is not text: refused', errs(screenWith({ resendLabel: 5 })).some((e) => /resendLabel/.test(e)))
  check('the designer offers both', ['props.uploadRetrySeconds', 'props.resendLabel'].every((path) => CONTROLS.recorder.properties.some((g) => g.fields.some((f) => f.path === path))) && CONTROLS.recorder.props.includes('uploadRetrySeconds') && CONTROLS.recorder.props.includes('resendLabel'))
  const fin = { ...initialSession([{ id: 'q', text: 'Q', thinkSeconds: 0, answerSeconds: 60 }]), phase: 'finishing', endedBy: 'completed' }
  const uns = sessionStep(fin, { type: 'unsent', error: 'The video could not be sent: 403' })
  check('step: finishing → unsent, with why', uns.phase === 'unsent' && /403/.test(uns.error))
  check('step: unsent → done once sent', sessionStep(uns, { type: 'finished' }).phase === 'done')
  check('step: unsent only from finishing or unsent', sessionStep({ ...fin, phase: 'answer' }, { type: 'unsent' }).phase === 'answer')
}

/** A storage whose answers are given in turn (the last repeats). */
function storageSaying(...statuses) {
  const puts = []
  let i = 0
  const s = { puts, fetch: async (url, init) => { const status = statuses[Math.min(i++, statuses.length - 1)]; puts.push({ url, size: init.body.size, status }); return { ok: status < 400, status } } }
  s.from = (...next) => { statuses.splice(0, statuses.length, ...next); i = 0 }
  return s
}
function keptHost(b) {
  const { host, calls } = fakeHost([{ id: 'q1', text: 'One', thinkSeconds: 0, answerSeconds: 60 }])
  let n = 0
  calls.links = 0
  host.uploadLink = async () => { calls.links++; n++; return { url: 'https://bucket.s3.amazonaws.com/iv/asha.webm?try=' + n, key: 'iv/asha.webm' } }
  b.env.sleep = async (ms) => { calls.slept = (calls.slept || 0) + ms; b.advance(ms) }
  return { host, calls }
}
async function settle(m, until) {
  for (let i = 0; i < 60 && !until(m.out.current.phase); i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)) })
}
{
  // The storage refuses twice, then takes it — within the seconds.
  const b = fakeBrowser()
  const s3 = storageSaying(503, 500, 200)
  Object.assign(b.env, { Blob: FakeBlob, fetch: s3.fetch })
  const { host, calls } = keptHost(b)
  const m = await mount(b, host, { uploadFrom: 'interviewUploadLink', uploadRetrySeconds: 180 })
  await act(async () => { await m.out.current.begin() })
  await act(async () => { b.recorders[0].emit(100); b.recorders[0].emit(120) })
  await act(async () => { m.out.current.next() })
  await settle(m, (p) => p === 'done' || p === 'unsent' || p === 'failed')
  check('refused, then tried again by itself — a new link each time — until it went', s3.puts.length === 3 && calls.links === 3 && new Set(s3.puts.map((x) => x.url)).size === 3, JSON.stringify(s3.puts))
  check('...the same whole video each time', s3.puts.every((x) => x.size === 227), JSON.stringify(s3.puts))
  check('...the host told once, with where it went', calls.finish.length === 1 && calls.finish[0].uploaded && calls.finish[0].uploaded.key === 'iv/asha.webm' && calls.finish[0].endedBy === 'completed', JSON.stringify(calls.finish))
  check('...nothing logged as failed, nothing through sendChunk, done', !calls.logs.some((e) => e.kind === 'upload-failed') && calls.chunks.length === 0 && m.out.current.phase === 'done')
  await m.unmount()
}
{
  // The storage keeps refusing: tried for the seconds, then the button; the host waits.
  const b = fakeBrowser()
  const s3 = storageSaying(403)
  Object.assign(b.env, { Blob: FakeBlob, fetch: s3.fetch })
  const { host, calls } = keptHost(b)
  const m = await mount(b, host, { uploadFrom: 'interviewUploadLink', uploadRetrySeconds: 180, resendLabel: 'Save and send' })
  await act(async () => { await m.out.current.begin() })
  await act(async () => { b.recorders[0].emit(100) })
  await act(async () => { m.out.current.next() })
  await settle(m, (p) => p === 'unsent' || p === 'done' || p === 'failed')
  check('after the seconds: unsent — kept on the page, not failed', m.out.current.phase === 'unsent' && /could not be sent/.test(m.out.current.error), m.out.current.phase + ' ' + m.out.current.error)
  check('...it kept trying for those seconds, not longer', calls.slept >= 180000 && calls.slept < 200000 && s3.puts.length > 3, calls.slept + ' ms, ' + s3.puts.length + ' tries')
  check('...the host NOT told the session ended — the app keeps it open', calls.finish.length === 0, JSON.stringify(calls.finish))
  check('...logged once as upload-failed, with how many tries', calls.logs.filter((e) => e.kind === 'upload-failed').length === 1 && calls.logs.find((e) => e.kind === 'upload-failed').detail.tries === s3.puts.length)
  check('...closing the page asks first', b.env.window.count('beforeunload') === 1)
  check('...nothing went through the server', calls.chunks.length === 0)
  const before = s3.puts.length
  await act(async () => { await m.out.current.resend() })
  check('Save and send, storage still refusing: one more try, still unsent, still kept', s3.puts.length === before + 1 && m.out.current.phase === 'unsent' && calls.finish.length === 0)
  check('...the press is logged', calls.logs.some((e) => e.kind === 'resent' && e.detail.ok === false))
  s3.from(200)
  await act(async () => { await m.out.current.resend() })
  await settle(m, (p) => p === 'done' || p === 'failed')
  check('Save and send, storage taking it: sent, the host told with where it went, done', m.out.current.phase === 'done' && calls.finish.length === 1 && calls.finish[0].uploaded.key === 'iv/asha.webm', m.out.current.phase + ' ' + JSON.stringify(calls.finish))
  check('...the page may be closed now', b.env.window.count('beforeunload') === 0)
  check('...the press logged as ok', calls.logs.some((e) => e.kind === 'resent' && e.detail.ok === true))
  await m.unmount()
}

const failed = results.filter(([, ok]) => !ok)
console.log(`\n${results.length - failed.length}/${results.length} passed`)
if (failed.length) process.exit(1)
