// THE RECORDER'S CONTROLLER (recorder.js says what a recorder is). Owns the
// camera, the MediaRecorder, the clocks and the watchers — another tab, full
// screen, a screen plugged in, the camera lost — and dispatches what happened
// to the pure sessionStep. The view (designs/RecorderView.jsx) only draws what
// this returns and calls its functions.
//
// Every browser object is read through `env` (default: the real ones), so a
// test drives the whole session with fakes.

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import {
  recorderSettings, questionsOf, environmentProblems, cameraProblem, pickMimeType, cameraConstraints, recordingOptions,
  initialSession, sessionStep, secondsLeft, createChunkQueue, RECORDER_EVENTS, RUNNING,
  uploadLinkOf, sendsWhole, keepsUnsent, RETRY_DELAYS
} from './recorder.js'

const TICK_MS = 250

/** The real browser, read when needed (never at import: this file also loads in node). */
function browserEnv() {
  const w = typeof window !== 'undefined' ? window : undefined
  return {
    window: w,
    document: typeof document !== 'undefined' ? document : undefined,
    navigator: typeof navigator !== 'undefined' ? navigator : undefined,
    screen: w ? w.screen : undefined,
    MediaRecorder: typeof MediaRecorder !== 'undefined' ? MediaRecorder : undefined,
    Blob: typeof Blob !== 'undefined' ? Blob : undefined,
    fetch: typeof fetch !== 'undefined' ? (url, init) => fetch(url, init) : undefined,
    now: () => Date.now(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    setInterval: (f, ms) => setInterval(f, ms),
    clearInterval: (t) => clearInterval(t)
  }
}

/** What environmentProblems needs to know, read from the browser. */
export function readEnvironment(env) {
  const nav = env.navigator || {}
  const doc = env.document || {}
  const w = env.window || {}
  const screen = env.screen || {}
  const root = doc.documentElement || {}
  return {
    secure: w.isSecureContext !== false,
    getUserMedia: Boolean(nav.mediaDevices && nav.mediaDevices.getUserMedia),
    mediaRecorder: typeof env.MediaRecorder === 'function',
    // Chromium only. undefined elsewhere — and that is the point: "cannot tell" is not "one screen".
    isExtended: typeof screen.isExtended === 'boolean' ? screen.isExtended : undefined,
    fullscreen: typeof root.requestFullscreen === 'function',
    touchOnly: Boolean(nav.maxTouchPoints > 0 && w.matchMedia && w.matchMedia('(pointer: coarse)').matches && !w.matchMedia('(any-pointer: fine)').matches)
  }
}

/**
 * @param {object} o
 * @param {object} o.props      the node's props (recorderSettings fills the rest)
 * @param {object} o.recording  the host's { session, start, sendChunk, log, finish, uploadLink? } — see recorder.js
 * @param {object} [o.env]      browser objects, for tests
 */
export function useRecorder({ props, recording, env: envIn } = {}) {
  const env = useMemo(() => ({ ...browserEnv(), ...(envIn || {}) }), [envIn])
  const settings = useMemo(() => recorderSettings(props), [props])
  const session = recording && recording.session
  const questions = useMemo(() => questionsOf(session), [session])
  const [state, dispatch] = useReducer(sessionStep, questions, initialSession)
  const [now, setNow] = useState(() => env.now())
  const [upload, setUpload] = useState({ queued: 0, sent: 0, bytes: 0, retries: 0, lastError: null, fatal: null, sending: false })
  const [away, setAway] = useState({ page: false, fullScreen: false })
  const [stream, setStream] = useState(null)

  const hostRef = useRef(recording); hostRef.current = recording
  const streamRef = useRef(null)
  const recorderRef = useRef(null)
  const queueRef = useRef(null)
  const t0Ref = useRef(null)
  const mimeRef = useRef('')
  // Straight to storage (uploadFrom): the pieces kept here, in order, until the end.
  const wholeRef = useRef(false)
  const piecesRef = useRef([])
  // What finish is told once a kept video is sent (uploadRetrySeconds): { chunks, durationMs, endedBy }.
  const endRef = useRef(null)
  const liveRef = useRef(true)
  const resendingRef = useRef(false)
  const stateRef = useRef(state); stateRef.current = state
  const settingsRef = useRef(settings); settingsRef.current = settings

  /** ms since recording began — what every log entry's `at` is. */
  const at = useCallback(() => (t0Ref.current === null ? 0 : env.now() - t0Ref.current), [env])
  const log = useCallback((kind, detail) => {
    const host = hostRef.current
    if (!host || typeof host.log !== 'function') return
    // Best effort: a log entry lost to the network must never stop the video.
    Promise.resolve().then(() => host.log({ kind, at: at(), ...(detail ? { detail } : {}) })).catch(() => {})
  }, [at])

  const stopTracks = useCallback(() => {
    const s = streamRef.current
    if (s && s.getTracks) s.getTracks().forEach((t) => { try { t.stop() } catch (_) { /* gone already */ } })
    streamRef.current = null
    setStream(null)
  }, [])

  // ── checking: the browser, then the camera ─────────────────────────
  useEffect(() => {
    if (state.phase !== 'checking') return undefined
    let live = true
    const problems = environmentProblems(readEnvironment(env), settings)
    if (problems.length) { dispatch({ type: 'checked', problems }); return undefined }
    if (streamRef.current) { dispatch({ type: 'checked', problems: [] }); return undefined }
    env.navigator.mediaDevices.getUserMedia(cameraConstraints(settings))
      .then((s) => {
        if (!live) { s.getTracks().forEach((t) => t.stop()); return }
        streamRef.current = s
        setStream(s)
        dispatch({ type: 'checked', problems: [] })
      })
      .catch((err) => { if (live) dispatch({ type: 'checked', problems: [{ code: 'camera', message: cameraProblem(err) }] }) })
    return () => { live = false }
  }, [state.phase, env, settings])

  // A screen plugged in or out while waiting to start: check again.
  useEffect(() => {
    const screen = env.screen
    if (!settings.singleScreen || !screen || typeof screen.addEventListener !== 'function') return undefined
    if (state.phase !== 'ready' && state.phase !== 'blocked') return undefined
    const onChange = () => dispatch({ type: 'recheck' })
    screen.addEventListener('change', onChange)
    return () => screen.removeEventListener('change', onChange)
  }, [env, settings.singleScreen, state.phase])

  // ── starting ───────────────────────────────────────────────────────
  const [starting, setStarting] = useState(false)
  const begin = useCallback(async () => {
    if (stateRef.current.phase !== 'ready' || starting) return
    setStarting(true)
    try {
      const s = settingsRef.current
      // Full screen needs this press — it cannot be asked for later by itself.
      if (s.fullScreen && env.document && env.document.documentElement && !env.document.fullscreenElement) {
        await env.document.documentElement.requestFullscreen()
      }
      const mimeType = pickMimeType(env.MediaRecorder && env.MediaRecorder.isTypeSupported ? (t) => env.MediaRecorder.isTypeSupported(t) : null)
      mimeRef.current = mimeType
      const host = hostRef.current
      if (host && typeof host.start === 'function') {
        await host.start({ mimeType, settings: s, environment: readEnvironment(env) })
      }
      // Straight to storage: each piece is kept here, not sent, until the end.
      wholeRef.current = sendsWhole(s, host)
      piecesRef.current = []
      const queue = createChunkQueue({
        send: wholeRef.current
          ? (blob, o) => { piecesRef.current[o.seq] = blob }
          : (blob, o) => hostRef.current.sendChunk(blob, o),
        onChange: setUpload
      })
      queueRef.current = queue
      const rec = new env.MediaRecorder(streamRef.current, recordingOptions(mimeType, s))
      rec.ondataavailable = (e) => { if (e && e.data && e.data.size) queue.push(e.data) }
      recorderRef.current = rec
      rec.start(s.chunkSeconds * 1000)
      t0Ref.current = env.now()
      setNow(env.now())
      log(RECORDER_EVENTS.STARTED, { mimeType: mimeType || (rec.mimeType || ''), questions: questions.length })
      dispatch({ type: 'begin', at: env.now() })
    } catch (err) {
      if (env.document && env.document.fullscreenElement && env.document.exitFullscreen) env.document.exitFullscreen().catch(() => {})
      dispatch({ type: 'failed', error: (err && err.message) || 'Could not start.' })
    } finally {
      setStarting(false)
    }
  }, [env, log, questions.length, starting])

  // ── each question, logged as it starts ─────────────────────────────
  const loggedRef = useRef('')
  // Thinking time cut short by the person ("Start answering"), not run out.
  const skipRef = useRef(false)
  useEffect(() => {
    if (!RUNNING.includes(state.phase)) return
    const q = state.questions[state.index]
    const key = state.index + ':' + state.phase
    if (loggedRef.current === key) return
    if (!loggedRef.current.startsWith(state.index + ':')) log(RECORDER_EVENTS.QUESTION, { index: state.index, id: q.id })
    if (state.phase === 'answer') log(RECORDER_EVENTS.ANSWERING, { index: state.index, id: q.id, skipped: skipRef.current })
    skipRef.current = false
    loggedRef.current = key
  }, [state, log])

  // ── the clock ──────────────────────────────────────────────────────
  useEffect(() => {
    if (!RUNNING.includes(state.phase)) return undefined
    const t = env.setInterval(() => setNow(env.now()), TICK_MS)
    return () => env.clearInterval(t)
  }, [env, state.phase])

  useEffect(() => {
    if (!RUNNING.includes(state.phase)) return
    if (t0Ref.current !== null && now - t0Ref.current >= settings.maxMinutes * 60000) {
      log(RECORDER_EVENTS.TIME_UP)
      dispatch({ type: 'end', endedBy: 'time-up', at: now })
      return
    }
    // Waiting behind "Return to full screen" stops no clock: the time is the question's.
    if (secondsLeft(state, now) === 0) dispatch({ type: 'next', at: now })
  }, [now, state, settings.maxMinutes, log])

  const answerNow = useCallback(() => { if (stateRef.current.phase === 'think') skipRef.current = true; dispatch({ type: 'answer', at: env.now() }) }, [env])
  const next = useCallback(() => { if (stateRef.current.phase === 'think') skipRef.current = true; dispatch({ type: 'next', at: env.now() }) }, [env])

  // ── the watchers, while recording ──────────────────────────────────
  const running = RUNNING.includes(state.phase)
  useEffect(() => {
    if (!running) return undefined
    const doc = env.document
    const w = env.window
    const screen = env.screen
    const offs = []
    const on = (target, name, f) => { if (target && target.addEventListener) { target.addEventListener(name, f); offs.push(() => target.removeEventListener(name, f)) } }
    const end = (endedBy) => dispatch({ type: 'end', endedBy, at: env.now() })

    let pageAway = false
    const leave = () => {
      if (pageAway) return
      pageAway = true
      setAway((a) => ({ ...a, page: true }))
      log(RECORDER_EVENTS.LEFT_PAGE)
      if (settingsRef.current.onLeave === 'end') end('left-page')
    }
    const back = () => {
      if (!pageAway) return
      pageAway = false
      setAway((a) => ({ ...a, page: false }))
      log(RECORDER_EVENTS.RETURNED)
    }
    on(doc, 'visibilitychange', () => (doc.hidden ? leave() : back()))
    on(w, 'blur', leave)
    on(w, 'focus', back)

    if (settingsRef.current.fullScreen) {
      on(doc, 'fullscreenchange', () => {
        if (doc.fullscreenElement) { setAway((a) => ({ ...a, fullScreen: false })); log(RECORDER_EVENTS.BACK_FULL_SCREEN) }
        else { setAway((a) => ({ ...a, fullScreen: true })); log(RECORDER_EVENTS.LEFT_FULL_SCREEN) }
      })
    }
    if (settingsRef.current.singleScreen) {
      on(screen, 'change', () => {
        if (screen.isExtended === true) { log(RECORDER_EVENTS.SECOND_SCREEN); end('second-screen') }
      })
    }
    const s = streamRef.current
    ;(s && s.getTracks ? s.getTracks() : []).forEach((track) => on(track, 'ended', () => { log(RECORDER_EVENTS.CAMERA_LOST, { kind: track.kind }); end('camera-lost') }))

    // Closing the tab mid-way: the browser asks first.
    on(w, 'beforeunload', (e) => { e.preventDefault(); e.returnValue = '' })
    return () => offs.forEach((off) => off())
  }, [running, env, log])

  const returnFullScreen = useCallback(async () => {
    const doc = env.document
    if (doc && doc.documentElement && !doc.fullscreenElement) {
      try { await doc.documentElement.requestFullscreen() } catch (_) { /* the overlay stays */ }
    }
  }, [env])

  /**
   * STRAIGHT TO STORAGE: the kept pieces as ONE video, sent in one request to
   * the signed link the app's uploadLink function makes → { uploaded: { key, bytes } }.
   * Only there: if the link or the storage refuses, it is logged and the video
   * is not sent anywhere else → { error }.
   */
  const sendWhole = useCallback(async ({ quiet } = {}) => {
    const host = hostRef.current
    const pieces = piecesRef.current.filter(Boolean)
    if (!pieces.length) return {}
    const type = (mimeRef.current || (pieces[0] && pieces[0].type) || 'video/webm').split(';')[0]
    const video = new env.Blob(pieces, { type })
    try {
      setUpload((u) => ({ ...u, sending: true }))
      const link = uploadLinkOf(await host.uploadLink({ contentType: type, bytes: video.size }))
      if (!link) throw new Error('No link to send the video to.')
      const res = await env.fetch(link.url, { method: link.method, headers: link.headers, body: video })
      if (!res || !res.ok) throw new Error('The storage refused the video (' + (res ? res.status : 'no answer') + ').')
      setUpload((u) => ({ ...u, sent: pieces.length, bytes: video.size, sending: false }))
      return { uploaded: { key: link.key, bytes: video.size } }
    } catch (err) {
      const reason = String((err && err.message) || err).slice(0, 300)
      if (!quiet) log(RECORDER_EVENTS.UPLOAD_FAILED, { reason })
      setUpload((u) => ({ ...u, sending: false, lastError: reason }))
      return { error: 'The video could not be sent: ' + reason, reason }
    }
  }, [env, log])

  /**
   * KEPT UNTIL SENT (uploadRetrySeconds): sendWhole again and again — a new
   * link each time — after RETRY_DELAYS, until the storage takes it or the
   * seconds run out. Logged once, at the end, if it never went.
   */
  const sendUntilSent = useCallback(async () => {
    const until = env.now() + settingsRef.current.uploadRetrySeconds * 1000
    let tries = 0
    for (;;) {
      tries++
      const whole = await sendWhole({ quiet: true })
      if (whole.uploaded || !whole.error) return whole
      setUpload((u) => ({ ...u, retries: u.retries + 1 }))
      const left = until - env.now()
      if (left <= 0 || !liveRef.current) {
        log(RECORDER_EVENTS.UPLOAD_FAILED, { reason: whole.reason, tries })
        return whole
      }
      await env.sleep(Math.min(RETRY_DELAYS[Math.min(tries - 1, RETRY_DELAYS.length - 1)], left))
      if (!liveRef.current) return whole
    }
  }, [env, log, sendWhole])

  /** The host told the session ended, with where the video went → finished; or failed. */
  const finishWith = useCallback(async (uploaded) => {
    const host = hostRef.current
    try {
      if (host && typeof host.finish === 'function') await host.finish({ ...endRef.current, uploaded })
      if (liveRef.current) dispatch({ type: 'finished' })
    } catch (err) {
      if (liveRef.current) dispatch({ type: 'failed', error: (err && err.message) || 'The recording could not be sent.' })
    }
  }, [])

  /** resendLabel pressed: the same kept video, to the same storage, once more. */
  const resend = useCallback(async () => {
    if (stateRef.current.phase !== 'unsent' || resendingRef.current) return
    resendingRef.current = true
    try {
      const whole = await sendWhole({ quiet: true })
      log(RECORDER_EVENTS.RESENT, whole.uploaded ? { ok: true } : { ok: false, reason: whole.reason })
      if (whole.uploaded) await finishWith(whole.uploaded)
      else if (liveRef.current) dispatch({ type: 'unsent', error: whole.error })
    } finally {
      resendingRef.current = false
    }
  }, [sendWhole, finishWith, log])

  // While a kept video waits for resendLabel, closing the page asks first.
  useEffect(() => {
    if (state.phase !== 'unsent') return undefined
    const w = env.window
    const guard = (e) => { e.preventDefault(); e.returnValue = '' }
    if (w && w.addEventListener) w.addEventListener('beforeunload', guard)
    return () => { if (w && w.removeEventListener) w.removeEventListener('beforeunload', guard) }
  }, [state.phase, env])

  // ── finishing: the last piece, every piece sent, then the host told ──
  useEffect(() => {
    if (state.phase !== 'finishing') return undefined
    let live = true
    const w = env.window
    const guard = (e) => { e.preventDefault(); e.returnValue = '' }
    if (w && w.addEventListener) w.addEventListener('beforeunload', guard)
    ;(async () => {
      const rec = recorderRef.current
      if (rec && rec.state !== 'inactive') {
        await new Promise((resolve) => {
          const prev = rec.onstop
          rec.onstop = (e) => { if (prev) prev(e); resolve() }
          try { rec.stop() } catch (_) { resolve() }
        })
      }
      const durationMs = at()
      stopTracks()
      const doc = env.document
      if (doc && doc.fullscreenElement && doc.exitFullscreen) doc.exitFullscreen().catch(() => {})
      log(RECORDER_EVENTS.ENDED, { endedBy: state.endedBy })
      const queue = queueRef.current
      try {
        if (queue) await queue.drain()
        // Kept until sent (uploadRetrySeconds): tried again by itself, then
        // resendLabel; the host is told only once the storage has it.
        if (wholeRef.current && keepsUnsent(settingsRef.current)) {
          endRef.current = { chunks: queue ? queue.count : 0, durationMs, endedBy: state.endedBy }
          const kept = await sendUntilSent()
          if (!live) return
          if (kept.uploaded) await finishWith(kept.uploaded)
          else dispatch({ type: 'unsent', error: kept.error })
          return
        }
        // Straight to storage: the whole video now, in one request.
        const whole = wholeRef.current ? await sendWhole() : {}
        const host = hostRef.current
        // The host is told the session ended either way; uploaded only when the storage took it.
        if (host && typeof host.finish === 'function') await host.finish({ chunks: queue ? queue.count : 0, durationMs, endedBy: state.endedBy, ...(whole.uploaded ? { uploaded: whole.uploaded } : {}) })
        if (whole.error) throw new Error(whole.error)
        if (live) dispatch({ type: 'finished' })
      } catch (err) {
        if (live) dispatch({ type: 'failed', error: (err && err.message) || 'The recording could not be sent.' })
      }
    })()
    return () => { live = false; if (w && w.removeEventListener) w.removeEventListener('beforeunload', guard) }
  }, [state.phase]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── leaving the page this is on ────────────────────────────────────
  useEffect(() => { liveRef.current = true; return () => {
    liveRef.current = false
    const rec = recorderRef.current
    if (rec && rec.state !== 'inactive') { try { rec.stop() } catch (_) { /* gone */ } }
    if (queueRef.current) queueRef.current.abort()
    stopTracks()
  } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const recheck = useCallback(() => dispatch({ type: 'recheck' }), [])

  return {
    settings,
    questions,
    phase: state.phase,
    problems: state.problems,
    error: state.error,
    endedBy: state.endedBy,
    index: state.index,
    question: state.index >= 0 ? state.questions[state.index] : null,
    secondsLeft: secondsLeft(state, now),
    elapsedMs: t0Ref.current === null ? 0 : Math.max(0, now - t0Ref.current),
    upload,
    away,
    stream,
    starting,
    who: session && session.who ? String(session.who) : '',
    begin,
    answerNow,
    next,
    recheck,
    returnFullScreen,
    resend
  }
}
