// RECORDER — a recorded, proctored session: questions shown one at a time
// while the camera and microphone record ONE continuous video, sent to the
// server in small pieces as it records. For a video interview, an exam, a
// spoken assessment.
//
//   { "type": "recorder", "props": {
//       "title": "Your interview", "intro": "Answer each question out loud.",
//       "singleScreen": true, "fullScreen": true, "onLeave": "log",
//       "chunkSeconds": 5, "maxMinutes": 90,
//       "maxHeight": 720, "videoBitsPerSecond": 700000,
//       "uploadFrom": "interviewUploadLink",
//       "uploadRetrySeconds": 180, "resendLabel": "Save and send" } }
//
// WHAT is asked, and WHERE the video goes, are the APP's, never the
// document's — the questions are data the app keeps, and the person
// recording may not even be signed in (a link with a token). So the host
// hands both in:
//
//   <FactoryScreen recording={{
//     session: { questions: [{ id, text, thinkSeconds?, answerSeconds? }], who?, resume? },
//     start:     async ({ mimeType, settings, environment, signal }) → { resumeAt? } | void,
//     sendChunk: async (blob, { seq, signal }) → void   // seq counts from 0; resend the same seq on retry
//     log:       async ({ kind, at, detail? }) → void   // what happened, `at` ms since recording began
//     finish:    async ({ chunks, durationMs, endedBy, uploaded? }) → void
//     uploadLink?: async ({ contentType, bytes, signal }) → { url, method?, headers?, key? }
//   }} />
//
// STRAIGHT TO STORAGE (`uploadFrom`): the pieces stay in the browser and,
// when the session ends, the whole video is sent in ONE request to a signed
// link — e.g. an S3 bucket's, made by @xeplr/actions `s3-upload-link` — so
// the video never passes through the app's server. `uploadFrom` names the
// app's function (event "uploadLink") that makes the link; on a factory
// screen the host's `uploadLink` (createFactoryApi) asks @xeplr/factory to
// run it, and a host may also hand `uploadLink` in itself. `finish` is then
// told `uploaded: { key, bytes }`. Only there: if the link or the storage
// refuses, it is logged (`upload-failed`), `finish` is told without
// `uploaded`, and the session ends saying the video could not be sent.
//
// UNTIL IT IS SENT (`uploadRetrySeconds`, with `uploadFrom`): a video the
// storage did not take is NOT given up. The recorder keeps it in the page and
// tries again by itself — a new link each time — for that many seconds; then
// the page shows a button (`resendLabel`, "Save and send") that sends the same
// video to the same storage again, as often as the person presses it. `finish`
// is called only once the storage has the video, so the app keeps the session
// open meanwhile; the page asks before it is closed. Still only to storage,
// never through the server. 0 (the default): one try, as above.
//
// The document only says what is enforced and how the session reads.
//
// ONE VIDEO, not one per question: a gap between per-question recordings is
// a gap nobody sees, so the camera runs from Start to the end, and each
// question's start is LOGGED (`question`, with its offset) so a reviewer can
// jump to it.
//
// WHAT IS ENFORCED, and how honest each check is:
//   - camera (always) and microphone (`microphone`, default on): asked for at
//     the start; a track that ends mid-way (camera unplugged, permission
//     taken back) ends the session — `camera-lost`.
//   - one screen (`singleScreen`, default on): `screen.isExtended`, which only
//     Chromium browsers (Chrome, Edge, Opera, Brave) have. Elsewhere the check
//     cannot be made, so the session REFUSES to start and asks for Chrome or
//     Edge, rather than pretend. A screen plugged in mid-way ends it —
//     `second-screen`.
//   - full screen (`fullScreen`, default on): asked for on Start (it needs a
//     press). Leaving it is logged and the session waits behind "Return to
//     full screen".
//   - leaving the page (`onLeave`): another tab or window is always logged —
//     `left-page` / `returned`; `"end"` also ends the session.
// A determined person can still cheat (a phone beside the screen). This
// makes the easy ways visible to the reviewer; it does not claim more.
//
// Pure: no React, no browser. The controller is useRecorder.js; the views
// designs/RecorderView.jsx (web) and native/NativeScreen.jsx (a phone says
// to open the link on a computer).

import { FUNCTION_NAME } from './events.js'

/** What a recorder does when its document says nothing. */
export const RECORDER_DEFAULTS = Object.freeze({
  title: '',
  intro: '',
  microphone: true,
  singleScreen: true,
  fullScreen: true,
  onLeave: 'log',
  chunkSeconds: 5,
  maxMinutes: 90,
  // The video's size and quality while it records. Unset (null): what the
  // browser chooses — about 2–3 Mbit/s, roughly 1 GB an hour.
  maxHeight: null,
  videoBitsPerSecond: null,
  // The app's function (event "uploadLink") whose signed link the whole video
  // is sent to at the end. Unset (null): every piece through sendChunk.
  uploadFrom: null,
  // With uploadFrom: how long a video the storage did not take is tried again
  // by itself, in seconds, before the page offers resendLabel. 0: one try.
  uploadRetrySeconds: 0,
  resendLabel: 'Save and send',
  startLabel: 'Start',
  doneText: 'Thank you — your answers have been sent.'
})

/** What leaving the page does: always logged; `end` also ends the session. */
export const LEAVE_RULES = ['log', 'end']

export const CHUNK_SECONDS = { min: 2, max: 30 }
export const MAX_MINUTES = { min: 1, max: 240 }
/** The camera picture's height asked for, in lines (480, 720…). */
export const VIDEO_HEIGHT = { min: 144, max: 2160 }
/** The video's bitrate asked of the browser's recorder, in bits per second. */
export const VIDEO_BITS = { min: 100000, max: 8000000 }
/** How long a video the storage did not take is tried again by itself, in seconds (uploadRetrySeconds). */
export const UPLOAD_RETRY_SECONDS = { min: 0, max: 1800 }
/** A question's own times, in seconds. */
export const THINK_SECONDS = { min: 0, max: 600, default: 30 }
export const ANSWER_SECONDS = { min: 10, max: 1800, default: 120 }
/** Most questions one session asks. */
export const MAX_QUESTIONS = 100
/** What a recorder's uploadFrom names: an app function registered for this event. */
export const UPLOAD_LINK_EVENT = 'uploadLink'

/** Every kind of entry `log` is called with. */
export const RECORDER_EVENTS = Object.freeze({
  STARTED: 'started',                 // recording began; detail: { mimeType, questions }
  QUESTION: 'question',               // detail: { index, id }
  ANSWERING: 'answering',             // thinking time over (or skipped); detail: { index, id, skipped }
  LEFT_PAGE: 'left-page',             // another tab or window
  RETURNED: 'returned',
  LEFT_FULL_SCREEN: 'left-full-screen',
  BACK_FULL_SCREEN: 'back-full-screen',
  SECOND_SCREEN: 'second-screen',     // a screen was plugged in mid-way — ends the session
  CAMERA_LOST: 'camera-lost',         // a track ended — ends the session
  TIME_UP: 'time-up',                 // maxMinutes reached — ends the session
  ENDED: 'ended',                     // detail: { endedBy }
  UPLOAD_FAILED: 'upload-failed',     // straight to storage refused; the video was not sent. detail: { reason, tries? }
  RESENT: 'resent'                    // the person pressed resendLabel; detail: { ok, reason? }
})

/** Why a session ended: `completed` — every question answered — or the event that ended it. */
export const ENDED_BY = ['completed', 'left-page', 'second-screen', 'camera-lost', 'time-up', 'stopped']

/** Containers tried, best first. Chromium records WebM; Safari only MP4 (but cannot pass the screen check). */
export const MIME_TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']

const text = (v) => (v === undefined || v === null ? '' : String(v))
const clamp = (n, r) => Math.min(r.max, Math.max(r.min, n))
const wholeIn = (v, r) => Number.isInteger(v) && v >= r.min && v <= r.max

/** The document's props with every default filled in. Bad values fall back (the checker already said so). */
export function recorderSettings(props) {
  const p = props && typeof props === 'object' ? props : {}
  const d = RECORDER_DEFAULTS
  const bool = (v, def) => (typeof v === 'boolean' ? v : def)
  const str = (v, def) => (typeof v === 'string' && v.trim() ? v : def)
  return {
    title: str(p.title, d.title),
    intro: str(p.intro, d.intro),
    microphone: bool(p.microphone, d.microphone),
    singleScreen: bool(p.singleScreen, d.singleScreen),
    fullScreen: bool(p.fullScreen, d.fullScreen),
    onLeave: LEAVE_RULES.includes(p.onLeave) ? p.onLeave : d.onLeave,
    chunkSeconds: wholeIn(p.chunkSeconds, CHUNK_SECONDS) ? p.chunkSeconds : d.chunkSeconds,
    maxMinutes: wholeIn(p.maxMinutes, MAX_MINUTES) ? p.maxMinutes : d.maxMinutes,
    maxHeight: wholeIn(p.maxHeight, VIDEO_HEIGHT) ? p.maxHeight : d.maxHeight,
    videoBitsPerSecond: wholeIn(p.videoBitsPerSecond, VIDEO_BITS) ? p.videoBitsPerSecond : d.videoBitsPerSecond,
    uploadFrom: typeof p.uploadFrom === 'string' && FUNCTION_NAME.test(p.uploadFrom) ? p.uploadFrom : d.uploadFrom,
    uploadRetrySeconds: wholeIn(p.uploadRetrySeconds, UPLOAD_RETRY_SECONDS) ? p.uploadRetrySeconds : d.uploadRetrySeconds,
    resendLabel: str(p.resendLabel, d.resendLabel),
    startLabel: str(p.startLabel, d.startLabel),
    doneText: str(p.doneText, d.doneText)
  }
}

/**
 * What the camera is opened with (getUserMedia): with `maxHeight`, a picture
 * of about that height — `ideal`, so a camera without that size still opens
 * (the browser scales the nearest one); without it, whatever the camera gives.
 */
export function cameraConstraints(settings) {
  const s = settings || RECORDER_DEFAULTS
  return { video: s.maxHeight ? { height: { ideal: s.maxHeight } } : true, audio: s.microphone !== false }
}

/**
 * What the browser's MediaRecorder is made with: the container, and with
 * `videoBitsPerSecond` the quality it records at — so the video is already
 * small as it is recorded, before any piece is sent. Nothing to say: undefined.
 */
export function recordingOptions(mimeType, settings) {
  const o = {}
  if (mimeType) o.mimeType = mimeType
  if (settings && settings.videoBitsPerSecond) o.videoBitsPerSecond = settings.videoBitsPerSecond
  return Object.keys(o).length ? o : undefined
}

/**
 * A signed link as the app's uploadLink function answered it, made safe to
 * send to: { url, method, headers, key } — or null when it cannot be used.
 * The url must be http(s); the method PUT (the default) or POST; headers
 * plain text values; key, what the storage calls the file, or null.
 */
export function uploadLinkOf(out) {
  const o = out && typeof out === 'object' ? out : {}
  const url = typeof o.url === 'string' ? o.url.trim() : ''
  if (!/^https?:\/\/\S+$/i.test(url)) return null
  const method = o.method === undefined || o.method === null || o.method === '' ? 'PUT' : String(o.method).toUpperCase()
  if (method !== 'PUT' && method !== 'POST') return null
  const headers = {}
  if (o.headers && typeof o.headers === 'object') {
    Object.keys(o.headers).forEach((k) => { if (typeof o.headers[k] === 'string' || typeof o.headers[k] === 'number') headers[k] = String(o.headers[k]) })
  }
  return { url, method, headers, key: typeof o.key === 'string' && o.key ? o.key : null }
}

/** Whether a video the storage did not take is kept and tried again (uploadRetrySeconds), rather than given up. */
export function keepsUnsent(settings) {
  return Boolean(settings && settings.uploadFrom && settings.uploadRetrySeconds > 0)
}

/** Whether this session sends the whole video to a signed link at the end: uploadFrom set, and a host that can ask for the link. */
export function sendsWhole(settings, host) {
  return Boolean(settings && settings.uploadFrom && host && typeof host.uploadLink === 'function')
}

/**
 * The questions to ask, from the host's session: each with an id, its text,
 * and its thinking and answering time (seconds, clamped). Ones with no text
 * are dropped; at most MAX_QUESTIONS.
 */
export function questionsOf(session) {
  const list = session && Array.isArray(session.questions) ? session.questions : []
  const out = []
  list.forEach((q, i) => {
    if (out.length >= MAX_QUESTIONS || !q || typeof q !== 'object') return
    const t = text(q.text).trim()
    if (!t) return
    const secs = (v, r) => (Number.isFinite(Number(v)) && v !== '' && v !== null && v !== undefined ? clamp(Math.round(Number(v)), r) : r.default)
    out.push({
      id: text(q.id).trim() || String(i + 1),
      text: t,
      thinkSeconds: secs(q.thinkSeconds, THINK_SECONDS),
      answerSeconds: secs(q.answerSeconds, ANSWER_SECONDS)
    })
  })
  return out
}

/** The longest a session can take, in seconds: every question's time, added up. */
export function sessionSeconds(questions) {
  return (questions || []).reduce((n, q) => n + q.thinkSeconds + q.answerSeconds, 0)
}

/**
 * What this browser lacks for the session, before anything is asked for —
 * `[{ code, message }]`, worded for the person in front of it. Empty: go on.
 *
 * @param {object} env  { secure, getUserMedia, mediaRecorder, isExtended (true | false | undefined), fullscreen, touchOnly }
 * @param {object} settings  recorderSettings(…)
 */
export function environmentProblems(env, settings) {
  const e = env || {}
  const s = settings || recorderSettings({})
  const out = []
  const chromeOrEdge = 'Open this link in Google Chrome or Microsoft Edge on a computer.'
  if (e.touchOnly) out.push({ code: 'phone', message: 'This needs a computer with a camera. ' + chromeOrEdge })
  if (!e.secure) out.push({ code: 'insecure', message: 'The camera works only on a secure (https) address.' })
  if (!e.getUserMedia || !e.mediaRecorder) out.push({ code: 'unsupported', message: 'This browser cannot record video. ' + chromeOrEdge })
  if (s.singleScreen) {
    if (e.isExtended === undefined || e.isExtended === null) out.push({ code: 'browser', message: 'This browser cannot check how many screens are connected. ' + chromeOrEdge })
    else if (e.isExtended === true) out.push({ code: 'second-screen', message: 'More than one screen is connected. Disconnect the others (or turn off screen mirroring and extending), then press Check again.' })
  }
  if (s.fullScreen && !e.fullscreen) out.push({ code: 'fullscreen', message: 'This browser cannot go full screen. ' + chromeOrEdge })
  return out.filter((p, i, all) => all.findIndex((x) => x.message === p.message) === i)
}

/** Why the camera could not be opened, from the error getUserMedia threw — in words a candidate can act on. */
export function cameraProblem(err) {
  const name = err && err.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'The camera or microphone was blocked. Allow both for this site (the camera icon in the address bar), then press Check again.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No camera or microphone was found. Connect one, then press Check again.'
  if (name === 'NotReadableError' || name === 'AbortError') return 'The camera is in use by another app. Close it (a video call, say), then press Check again.'
  return 'The camera could not be started' + (err && err.message ? ': ' + err.message : '.')
}

/** The first container this browser records, or '' to let it choose. `isSupported` is MediaRecorder.isTypeSupported. */
export function pickMimeType(isSupported) {
  if (typeof isSupported !== 'function') return ''
  return MIME_TYPES.find((t) => { try { return isSupported(t) } catch (_) { return false } }) || ''
}

// ── the session, step by step ──────────────────────────────────────────
//
// phase: checking → ready → think ⇄ answer … → finishing → done
//        checking → blocked (a problem; Check again goes back to checking)
//        any running phase → finishing (endedBy: why) → done | failed
//        finishing → unsent (uploadRetrySeconds: the storage did not take it) ⇄ resend → done
//
// Pure: (state, action) → state. The controller owns the clocks and the
// camera, and dispatches what happened.

export const RUNNING = ['think', 'answer']

export function initialSession(questions) {
  return { phase: 'checking', questions: questions || [], index: -1, problems: [], endedBy: null, error: null, startedAt: null, phaseAt: null }
}

/**
 * @param {object} state
 * @param {object} action  { type: 'checked', problems } | { type: 'recheck' } | { type: 'begin', at }
 *                         | { type: 'answer', at } | { type: 'next', at } | { type: 'end', endedBy, at }
 *                         | { type: 'finished' } | { type: 'failed', error }
 *                         | { type: 'unsent', error }  (the storage did not take the video; it is kept, resendLabel offered)
 */
export function sessionStep(state, action) {
  const s = state
  const a = action || {}
  const q = (i) => s.questions[i]
  const enterQuestion = (i, at) => {
    if (i >= s.questions.length) return { ...s, phase: 'finishing', endedBy: 'completed', phaseAt: at }
    return { ...s, index: i, phase: q(i).thinkSeconds > 0 ? 'think' : 'answer', phaseAt: at }
  }
  switch (a.type) {
    case 'checked':
      if (s.phase !== 'checking') return s
      return a.problems && a.problems.length ? { ...s, phase: 'blocked', problems: a.problems } : { ...s, phase: 'ready', problems: [] }
    case 'recheck':
      return s.phase === 'blocked' || s.phase === 'ready' ? { ...s, phase: 'checking', problems: [] } : s
    case 'begin':
      if (s.phase !== 'ready') return s
      if (!s.questions.length) return { ...s, phase: 'blocked', problems: [{ code: 'no-questions', message: 'There are no questions to answer.' }] }
      { const at = a.at === undefined ? null : a.at; return { ...enterQuestion(0, at), startedAt: at } }
    case 'answer':
      return s.phase === 'think' ? { ...s, phase: 'answer', phaseAt: a.at === undefined ? null : a.at } : s
    case 'next':
      if (s.phase === 'think') return { ...s, phase: 'answer', phaseAt: a.at === undefined ? null : a.at }
      return s.phase === 'answer' ? enterQuestion(s.index + 1, a.at === undefined ? null : a.at) : s
    case 'end':
      if (!RUNNING.includes(s.phase)) return s
      return { ...s, phase: 'finishing', endedBy: ENDED_BY.includes(a.endedBy) ? a.endedBy : 'stopped', phaseAt: a.at === undefined ? null : a.at }
    case 'finished':
      return s.phase === 'finishing' || s.phase === 'unsent' ? { ...s, phase: 'done', error: null } : s
    case 'unsent':
      return s.phase === 'finishing' || s.phase === 'unsent' ? { ...s, phase: 'unsent', error: text(a.error) || 'The video has not been sent yet.' } : s
    case 'failed':
      return { ...s, phase: 'failed', error: text(a.error) || 'Something went wrong.' }
    default:
      return s
  }
}

/** Seconds left in the current phase at `now` (ms), never below 0; null when no clock runs. */
export function secondsLeft(state, now) {
  if (!RUNNING.includes(state.phase) || state.phaseAt === null || state.phaseAt === undefined) return null
  const q = state.questions[state.index]
  if (!q) return null
  const total = state.phase === 'think' ? q.thinkSeconds : q.answerSeconds
  return Math.max(0, Math.ceil(total - (now - state.phaseAt) / 1000))
}

// ── sending the video ──────────────────────────────────────────────────

/** Waits before each retry of one piece, in ms; the last repeats. */
export const RETRY_DELAYS = [1000, 2000, 5000, 10000, 20000]

/**
 * The pieces of the video, sent ONE AT A TIME and IN ORDER — the server
 * appends them, so piece 3 must never land before piece 2. A piece that fails
 * is tried again (same seq) after RETRY_DELAYS, for as long as it takes: a
 * dropped Wi-Fi costs time, not the interview. An error with `fatal: true`
 * (the server refusing the session — expired, already finished) stops the
 * queue for good.
 *
 * @param {object} o  { send(blob, { seq, signal }), onChange?(stats), retryDelays?, sleep?(ms, signal) }
 * @returns {{ push(blob), drain(): Promise, stats(), abort() }}
 */
export function createChunkQueue(o) {
  const send = o.send
  const delays = o.retryDelays || RETRY_DELAYS
  const sleep = o.sleep || ((ms, signal) => new Promise((resolve) => {
    const t = setTimeout(resolve, ms)
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); resolve() }, { once: true })
  }))
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const signal = controller ? controller.signal : undefined
  const waiting = []
  let seq = 0
  let sent = 0
  let bytes = 0
  let retries = 0
  let lastError = null
  let fatal = null
  let running = null
  let stopped = false

  const stats = () => ({ queued: waiting.length, sent, bytes, retries, lastError, fatal, sending: Boolean(running) })
  const changed = () => { if (o.onChange) o.onChange(stats()) }

  async function run() {
    while (waiting.length && !stopped) {
      const piece = waiting[0]
      let attempt = 0
      for (;;) {
        if (stopped) return
        try {
          await send(piece.blob, { seq: piece.seq, signal })
          waiting.shift()
          sent += 1
          bytes += piece.blob && piece.blob.size ? piece.blob.size : 0
          lastError = null
          changed()
          break
        } catch (err) {
          if (stopped) return
          if (err && err.fatal) { fatal = err.message || 'The server refused the recording.'; stopped = true; changed(); return }
          lastError = (err && err.message) || 'Could not send'
          retries += 1
          changed()
          await sleep(delays[Math.min(attempt, delays.length - 1)], signal)
          attempt += 1
        }
      }
    }
  }

  function kick() {
    if (running || stopped) return running
    running = run().finally(() => { running = null; changed(); if (waiting.length && !stopped) kick() })
    return running
  }

  return {
    push(blob) {
      if (stopped || !blob || blob.size === 0) return
      waiting.push({ blob, seq: seq++ })
      changed()
      kick()
    },
    /** Resolves once every piece pushed so far is sent; rejects if the server refused the session. */
    async drain() {
      while ((waiting.length || running) && !stopped) await (running || kick())
      if (fatal) { const e = new Error(fatal); e.fatal = true; throw e }
    },
    stats,
    /** The number of pieces pushed so far. */
    get count() { return seq },
    abort() { stopped = true; if (controller) controller.abort(); changed() }
  }
}
