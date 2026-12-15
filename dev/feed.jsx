import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { FactoryScreen, createScreen, addControl, setNodeProperty } from '../src/index.js'
import './dev.css'

// A RECORD'S DISCUSSION, on its own (dev/feed.html): comments with files that
// open in the app, a decision drawn as a card with Agree / Not yet, and a
// compose box whose form takes several files. Everything is faked in memory.

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const stored = new Map()
const store = (blob, name) => { const path = `task_comment/files/${Math.random().toString(36).slice(2, 8)}__${name}`; stored.set(path, blob); return path }
const PNG = (color) => { const c = document.createElement('canvas'); c.width = 320; c.height = 200; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 320, 200); return new Promise((r) => c.toBlob(r, 'image/png')) }
const PDF = new Blob(['%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'], { type: 'application/octet-stream' })

const decision = { id: 'd1', st: 'wait', agreed: [] }
const comments = []
async function seed() {
  const a = store(await PNG('#c9a227'), 'plan-a.png')
  const b = store(await PNG('#3b6ea8'), 'plan-b.png')
  const pdf = store(PDF, 'layout-v2.pdf')
  const dwg = store(new Blob(['x']), 'layout.dwg')
  decision.files = [{ path: b, name: 'plan-b.png', badge: '✓ Final' }, { path: pdf, name: 'layout-v2.pdf', badge: '✓ Final' }, { path: a, name: 'plan-a.png', quiet: true }]
  comments.push({ id: 'c1', kind: 'comment', text: 'Two options for the verandah steps', author: { name: 'Asha Rao', badge: 'Studio' }, at: 'Mon, 10:20 am', files: [{ path: a, name: 'plan-a.png' }, { path: b, name: 'plan-b.png' }, { path: pdf, name: 'layout-v2.pdf' }, { path: dwg, name: 'layout.dwg' }] })
}
const ready = seed()

const feedEntries = () => {
  const card = {
    id: 'dec-' + decision.id, kind: 'comment', text: 'Verandah: plan B, with the wider steps', author: { name: 'Asha Rao', badge: 'Studio' }, at: 'Tue, 9:00 am',
    files: decision.files,
    card: { title: decision.st === 'ok' ? 'Decision · Agreed' : decision.st === 'no' ? 'Decision · Not agreed' : 'Decision · Waiting for the client', tone: decision.st,
      ticks: [{ label: 'Mr. Mehra', done: decision.agreed.includes('Mr. Mehra') }, { label: 'Mrs. Mehra', done: false }] },
    buttons: decision.st === 'wait' ? ['agree', 'notYet'] : []
  }
  return [...comments].reverse().concat([card])
}

let doc = createScreen({ id: 'task_view', name: 'Task', source: 'tasks' })
const added = addControl(doc, 'feed')
doc = added.document
const set = (k, v) => { doc = setNodeProperty(doc, added.node.id, 'props.' + k, v) }
set('title', 'Discussion')
set('entriesFrom', 'taskFeed')
set('compose', { screen: 'task_comment_edit', linkField: 'taskId', textField: 'body', fileField: 'files' })
set('entryButtons', [
  { id: 'agree', label: 'Agree', action: 'agreeDecision', variant: 'primary' },
  { id: 'notYet', label: 'Not yet', action: 'decisionNotYet', ask: { title: 'Not yet', note: 'Why not yet?' } }
])
doc = { ...doc, nodes: doc.nodes.map((n) => (n.id === added.node.id ? { ...n, h: 1.2 } : n)) }

const composeForm = { kind: 'xeplr-screen', id: 'task_comment_edit', nodes: [
  { id: 'n1', type: 'text', props: { name: 'body', label: 'Comment' } },
  { id: 'n2', type: 'file', props: { name: 'files', label: 'Files', multiple: true, maxFiles: 3 } }
] }

const api = {
  fetchFeed: async () => { await ready; await wait(60); return { entries: feedEntries() } },
  readFile: async (path) => { await wait(40); if (!stored.has(path)) throw new Error('No such file'); return stored.get(path) },
  uploadFile: async (file) => { await wait(60); return { path: store(file, file.name.replace(/[^A-Za-z0-9._-]+/g, '_')) } },
  loadScreen: async (id) => (id === 'task_comment_edit' ? composeForm : null),
  onSave: async (values) => {
    await wait(60)
    comments.push({ id: 'c' + (comments.length + 1), kind: 'comment', text: values.body, author: { name: 'You' }, at: 'Just now',
      files: (values.files || []).map((p) => ({ path: p })) })
    window.__saved = values
    return { id: 'c' + comments.length, ...values }
  },
  pressButton: async ({ button, note }) => {
    await wait(60)
    if (button === 'agree') { decision.agreed.push('Mr. Mehra'); decision.st = 'ok'; return { message: 'Agreed' } }
    decision.st = 'no'; decision.why = note; return { message: 'Sent back' }
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <div style={{ maxWidth: 760, margin: '24px auto', padding: '0 12px' }}>
      <FactoryScreen document={doc} record={{ id: 't1' }} {...api} onButtonDone={() => {}} />
    </div>
  </StrictMode>
)
