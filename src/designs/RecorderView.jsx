// THE RECORDER on the web (recorder.js): the checks, the camera's preview and
// the rules, then one question at a time with its clock, then the video sent.
// Draws what useRecorder returns; owns nothing. In the designer: a still of
// what a person will see, with no camera asked for.
import { useEffect, useRef } from 'react'
import { useRecorder } from '../useRecorder.js'
import { recorderSettings } from '../recorder.js'
import { boxStyle, fieldStyle } from './styles.js'

const clock = (s) => (s === null || s === undefined ? '' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)
const mb = (bytes) => (bytes / (1024 * 1024)).toFixed(1)

const ENDED_WORDS = {
  'left-page': 'The interview ended because you left this page.',
  'second-screen': 'The interview ended because a second screen was connected.',
  'camera-lost': 'The interview ended because the camera or microphone stopped.',
  'time-up': 'The interview ended because its time ran out.',
  stopped: 'The interview ended.'
}

export default function RecorderView({ node, design, recording }) {
  const p = node.props || {}
  const style = { ...fieldStyle(p.style), ...boxStyle(p.style) }
  if (design) return <RecorderDesign p={p} style={style} />
  if (!recording) {
    return <div className="xeplr-factory-recorder" style={style}><div className="xeplr-factory-invalid" role="alert">This page gives the recorder no session — the app passes <code>recording</code> to FactoryScreen.</div></div>
  }
  return <RecorderLive p={p} style={style} recording={recording} />
}

function RecorderDesign({ p, style }) {
  const s = recorderSettings(p)
  const rules = rulesOf(s)
  return (
    <div className="xeplr-factory-recorder xeplr-factory-recorder--design" style={style}>
      {s.title ? <div className="xeplr-factory-recorder-title">{s.title}</div> : null}
      <div className="xeplr-factory-recorder-stage">
        <div className="xeplr-factory-recorder-preview xeplr-factory-recorder-preview--still" aria-hidden="true">Camera</div>
        <div className="xeplr-factory-recorder-side">
          {s.intro ? <p className="xeplr-factory-recorder-intro">{s.intro}</p> : null}
          <ul className="xeplr-factory-recorder-rules">{rules.map((r) => <li key={r}>{r}</li>)}</ul>
          <span className="xeplr-factory-hint">The questions are the app's — they appear here one at a time, each with its clock.</span>
        </div>
      </div>
    </div>
  )
}

/** Every question answered on ONE clock: no time to think first (thinkSeconds 0). */
export function oneTimer(questions) {
  return (questions || []).length > 0 && questions.every((q) => !q.thinkSeconds)
}

/** What the person is told before Start: only what this document enforces. */
function rulesOf(s, questions) {
  const timing = !questions || !questions.length
    ? 'Each question has time to think, then time to answer. You can start answering early, and move on when you are done.'
    : oneTimer(questions)
      ? 'Each question has one timer. Answer, then move on — or it moves on by itself when the time is up.'
      : 'Each question has time to think, then time to answer. You can start answering early, and move on when you are done.'
  return [
    s.microphone ? 'Your camera and microphone record the whole session, as one video.' : 'Your camera records the whole session, as one video.',
    s.singleScreen ? 'Only one screen may be connected.' : null,
    s.fullScreen ? 'The session runs full screen.' : null,
    s.onLeave === 'end' ? 'Leaving this page (another tab or window) ends the session.' : 'Leaving this page (another tab or window) is noted for the reviewer.',
    timing
  ].filter(Boolean)
}

function Preview({ stream, small }) {   // small: 'small' (a corner) | 'live' (the big camera beside the question)
  const ref = useRef(null)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (v.srcObject !== stream) v.srcObject = stream || null
    if (stream && v.play) v.play().catch(() => {})
  }, [stream])
  return <video ref={ref} className={'xeplr-factory-recorder-preview' + (small ? ' xeplr-factory-recorder-preview--' + small : '')} muted playsInline autoPlay aria-label="Your camera" />
}

function RecorderLive({ p, style, recording }) {
  const r = useRecorder({ props: p, recording })
  const s = r.settings
  const total = r.questions.length

  return (
    <div className={'xeplr-factory-recorder xeplr-factory-recorder--' + r.phase} style={style}>
      {s.title && (r.phase === 'checking' || r.phase === 'blocked' || r.phase === 'ready') ? <div className="xeplr-factory-recorder-title">{s.title}</div> : null}

      {r.phase === 'checking' && <div className="xeplr-factory-hint" role="status">Checking your browser, camera and screens…</div>}

      {r.phase === 'blocked' && (
        <div className="xeplr-factory-recorder-blocked" role="alert">
          <strong>Before you can start</strong>
          <ul>{r.problems.map((x) => <li key={x.code + x.message}>{x.message}</li>)}</ul>
          <button type="button" className="xeplr-factory-primary" onClick={r.recheck}>Check again</button>
        </div>
      )}

      {r.phase === 'ready' && (
        <div className="xeplr-factory-recorder-stage">
          <Preview stream={r.stream} />
          <div className="xeplr-factory-recorder-side">
            {r.who ? <p className="xeplr-factory-recorder-who">{r.who}</p> : null}
            {s.intro ? <p className="xeplr-factory-recorder-intro">{s.intro}</p> : null}
            <p className="xeplr-factory-recorder-count">{total === 1 ? '1 question' : `${total} questions`}</p>
            <ul className="xeplr-factory-recorder-rules">{rulesOf(s, r.questions).map((x) => <li key={x}>{x}</li>)}</ul>
            <button type="button" className="xeplr-factory-primary xeplr-factory-recorder-start" onClick={r.begin} disabled={r.starting}>
              {r.starting ? 'Starting…' : s.startLabel}
            </button>
          </div>
        </div>
      )}

      {(r.phase === 'think' || r.phase === 'answer') && r.question && (
        <QuestionStage
          phase={r.phase} index={r.index} total={total} question={r.question} secondsLeft={r.secondsLeft}
          onAnswer={r.answerNow} onNext={r.next} trouble={Boolean(r.upload.lastError)}
          camera={<Preview stream={r.stream} small="live" />}
        />
      )}

      {r.away.fullScreen && (r.phase === 'think' || r.phase === 'answer') && (
        <div className="xeplr-factory-recorder-overlay" role="alertdialog" aria-label="Return to full screen">
          <p>You left full screen. This is noted for the reviewer, and the question's clock keeps running.</p>
          <button type="button" className="xeplr-factory-primary" onClick={r.returnFullScreen}>Return to full screen</button>
        </div>
      )}

      {r.phase === 'finishing' && (
        <div className="xeplr-factory-recorder-sending" role="status">
          {r.endedBy && r.endedBy !== 'completed' ? <p className="xeplr-factory-recorder-ended">{ENDED_WORDS[r.endedBy] || ENDED_WORDS.stopped}</p> : null}
          <strong>Sending your video — keep this page open.</strong>
          <span className="xeplr-factory-hint">{r.upload.queued ? `${r.upload.queued} part${r.upload.queued === 1 ? '' : 's'} left · ${mb(r.upload.bytes)} MB sent` : 'Almost done…'}</span>
          {r.upload.lastError ? <span className="xeplr-factory-hint">Connection trouble — trying again…</span> : null}
        </div>
      )}

      {r.phase === 'unsent' && (
        <div className="xeplr-factory-recorder-sending xeplr-factory-recorder-unsent" role="alert">
          {r.endedBy && r.endedBy !== 'completed' ? <p className="xeplr-factory-recorder-ended">{ENDED_WORDS[r.endedBy] || ENDED_WORDS.stopped}</p> : null}
          <strong>Your video has not been sent yet.</strong>
          <span>It is kept on this page. Keep the page open and press {s.resendLabel} to send it.</span>
          {r.error ? <span className="xeplr-factory-hint">{r.error}</span> : null}
          <button type="button" className="xeplr-factory-primary" onClick={r.resend} disabled={r.upload.sending}>
            {r.upload.sending ? 'Sending…' : s.resendLabel}
          </button>
        </div>
      )}

      {r.phase === 'done' && (
        <div className="xeplr-factory-recorder-done" role="status">
          {r.endedBy && r.endedBy !== 'completed' ? <p className="xeplr-factory-recorder-ended">{ENDED_WORDS[r.endedBy] || ENDED_WORDS.stopped}</p> : null}
          <p>{s.doneText}</p>
        </div>
      )}

      {r.phase === 'failed' && <div className="xeplr-factory-invalid" role="alert">{r.error}</div>}
    </div>
  )
}

/**
 * ONE QUESTION, RECORDING: the camera large, the question beside it with ONE
 * ring clock and Next. When the clock reaches 0 the controller moves on by
 * itself (useRecorder); Next moves on early. A question with time to think
 * (thinkSeconds > 0) shows "Time to think" and Start answering first.
 * Props only — `camera` is the live preview the caller draws.
 */
export function QuestionStage({ phase, index, total, question, secondsLeft, onAnswer, onNext, trouble, camera }) {
  const thinking = phase === 'think'
  const whole = Math.max(1, thinking ? question.thinkSeconds : question.answerSeconds)
  const left = secondsLeft === null || secondsLeft === undefined ? whole : secondsLeft
  const R = 70
  const round = 2 * Math.PI * R
  const last = index + 1 >= total
  return (
    <div className="xeplr-factory-recorder-question">
      <div className="xeplr-factory-recorder-bar">
        <span className="xeplr-factory-recorder-of">Question {index + 1} of {total}</span>
        <span className="xeplr-factory-recorder-steps" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => <span key={i} className={'xeplr-factory-recorder-step' + (i < index ? ' is-done' : i === index ? ' is-now' : '')} />)}
        </span>
        <span className="xeplr-factory-recorder-rec" aria-label="Recording"><span className="xeplr-factory-recorder-dot" aria-hidden="true" />REC</span>
      </div>
      <div className="xeplr-factory-recorder-qmain">
        {camera}
        <div className="xeplr-factory-recorder-qside">
          <p className="xeplr-factory-recorder-text">{question.text}</p>
          <div className="xeplr-factory-recorder-clock" role="timer" aria-live="off" aria-label={`${left} seconds left of ${whole}`}>
            <span className="xeplr-factory-recorder-ring">
              <svg viewBox="0 0 160 160" aria-hidden="true">
                <circle cx="80" cy="80" r={R} className="xeplr-factory-recorder-ring-track" />
                <circle cx="80" cy="80" r={R} className="xeplr-factory-recorder-ring-left" strokeDasharray={`${(round * left) / whole} ${round}`} transform="rotate(-90 80 80)" />
              </svg>
              <span className="xeplr-factory-recorder-ring-text">
                <span className="xeplr-factory-recorder-time">{clock(left)}</span>
                <span className="xeplr-factory-recorder-of-time">of {clock(whole)}</span>
              </span>
            </span>
            <span className="xeplr-factory-recorder-phase">
              {thinking
                ? 'Time to think. Your answering time starts after this, or when you press Start answering.'
                : last
                  ? 'Answer out loud. When the time is up, the interview finishes by itself.'
                  : 'Answer out loud. When the time is up, the next question starts by itself.'}
            </span>
          </div>
          <div className="xeplr-factory-recorder-actions">
            {thinking
              ? <button type="button" className="xeplr-factory-primary" onClick={onAnswer}>Start answering</button>
              : <button type="button" className="xeplr-factory-primary" onClick={onNext}>{last ? 'Finish' : 'Next question →'}</button>}
          </div>
          {!thinking ? <span className="xeplr-factory-hint">Done early? Move on now. There's no going back.</span> : null}
          {trouble ? <div className="xeplr-factory-hint" role="status">Connection trouble — the video is kept and sent when the connection is back.</div> : null}
        </div>
      </div>
    </div>
  )
}
