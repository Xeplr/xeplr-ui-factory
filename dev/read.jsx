import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { FactoryScreen } from '../src/index.js'
import { projectEdit, taskEdit, commentEdit } from './readDocs.js'
import './dev.css'

// READ-ONLY (dev/read.html): a studio's project as its client sees it —
// fields as words, no Save, no buttons, no + New; a task opened beside the
// list is read-only too, but its discussion still takes a comment and its
// card still offers Approve. ?read=0 shows the same screens editable.
// Faked in memory; window.__saves / __presses record what was sent.

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const readOnly = !/read=0/.test(location.search)
window.__saves = []
window.__presses = []
const stored = new Map([['projects/1__brief.pdf', new Blob(['%PDF-1.4\n'], { type: 'application/pdf' })]])
const TASKS = [{ id: 't1', name: 'Kitchen layout', status: 'Waiting for OK' }, { id: 't2', name: 'Site survey', status: 'Done' }]
const comments = [{ id: 'c1', kind: 'comment', text: 'First layout, two options', author: { name: 'Asha', badge: 'Studio' }, at: 'Mon, 10:20 am' }]
let answered = false

const api = {
  screens: { task_edit: taskEdit },
  loadScreen: async (id) => (id === 'task_comment_edit' ? commentEdit : id === 'task_edit' ? taskEdit : null),
  fetchOptions: async () => [],
  fetchRecord: async ({ id }) => { await wait(20); const t = TASKS.find((x) => x.id === id); return t ? { id: t.id, name: t.name, status: 'waiting_for_ok' } : null },
  fetchRows: async () => { await wait(20); return { rows: TASKS } },
  fetchFeed: async () => {
    await wait(30)
    return { entries: [{ id: 'v-1', kind: 'comment', text: 'Option A', author: { name: 'Asha', badge: 'Studio' }, at: 'Tue, 9:00 am',
      card: { title: answered ? 'Version 1 · Approved' : 'Version 1 · Waiting for the client\'s OK', tone: answered ? 'ok' : 'wait', ticks: [{ label: 'Ravi', done: answered }] },
      buttons: answered ? [] : ['approve'] }].concat([...comments].reverse()) }
  },
  readFile: async (path) => { await wait(20); return stored.get(path) || new Blob(['x']) },
  onSave: async (values, meta) => {
    await wait(30)
    window.__saves.push({ screen: meta && meta.screen, values })
    if (meta && meta.screen === 'task_comment_edit') comments.push({ id: 'c' + (comments.length + 1), kind: 'comment', text: values.body, author: { name: 'Ravi', badge: 'Client' }, at: 'Just now' })
    return { id: 'x' + window.__saves.length, ...values }
  },
  pressButton: async ({ button }) => { await wait(30); window.__presses.push(button); if (button === 'approve') answered = true; return { message: 'Approved — thank you' } }
}

const project = { id: 'p1', name: 'Mehta house', stage: 'active', startedOn: '2026-12-01', siteAddress: '12 Lake Road\nUdaipur', urgent: true, notes: '', brief: 'projects/1__brief.pdf' }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <div style={{ padding: '16px 12px' }}>
        <FactoryScreen document={projectEdit} record={project} urlKey="p" readOnly={readOnly} onButtonDone={() => {}} {...api} />
      </div>
    </BrowserRouter>
  </StrictMode>
)
