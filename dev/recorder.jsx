import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { FactoryScreen, createScreen, addControl, setNodeProperty } from '../src/index.js'
import './dev.css'

// A VIDEO INTERVIEW, on its own (dev/recorder.html): the real recorder over
// the browser's camera (a fake one in test/recorder.check.js), three
// questions on ONE clock each (thinkSeconds 0, 10 s), the video kept in
// memory. window.__recorded says what the "server" got.
const recorded = { started: 0, chunks: 0, bytes: 0, log: [], finished: null }
window.__recorded = recorded

let doc = createScreen({ id: 'interview_session', name: 'Interview' })
doc = { ...doc, layout: 'flow', width: 1600 }
const added = addControl(doc, 'recorder')
doc = added.document
const set = (k, v) => { doc = setNodeProperty(doc, added.node.id, 'props.' + k, v) }
set('title', 'Your video interview')
set('fullScreen', new URLSearchParams(location.search).get('full') !== '0')
set('chunkSeconds', 2)
// ?upload=1: straight to storage (a PUT to /storage/…, answered by the check),
// kept until sent for ?retry= seconds, then "Save and send".
const query = new URLSearchParams(location.search)
const straight = query.get('upload') === '1'
if (straight) {
  set('uploadFrom', 'devUploadLink')
  set('uploadRetrySeconds', Number(query.get('retry') || 4))
}

const questions = [
  { id: 'q1', text: 'Tell us about a project where data changed a decision. What did you find, and what happened next?', thinkSeconds: 0, answerSeconds: 10 },
  { id: 'q2', text: 'Which tool do you reach for first, and why?', thinkSeconds: 0, answerSeconds: 10 },
  { id: 'q3', text: 'Anything you would like us to know?', thinkSeconds: 0, answerSeconds: 10 }
]

const recording = {
  session: { questions, who: 'Asha Verma' },
  start: async () => { recorded.started++ },
  sendChunk: async (blob) => { recorded.chunks++; recorded.bytes += blob.size },
  log: async (entry) => { recorded.log.push(entry.kind + (entry.detail && entry.detail.id ? ':' + entry.detail.id : '')) },
  finish: async (summary) => { recorded.finished = summary },
  ...(straight ? { uploadLink: async () => ({ url: location.origin + '/storage/interview.webm', method: 'PUT', key: 'interview.webm' }) } : {})
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <div style={{ minHeight: '100vh', padding: 24, boxSizing: 'border-box' }}>
      <FactoryScreen document={doc} recording={recording} />
    </div>
  </StrictMode>
)
