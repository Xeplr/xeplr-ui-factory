import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { FactoryScreen } from '../src/index.js'
import './dev.css'

// A LIST AND A READER (dev/side.html): a project's tasks, each row opening
// the task's own screen BESIDE the list (openIn "side"), with a "3 of 5"
// progress column. ?list=cards draws the rows as cards. Faked in memory.

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const TASKS = Array.from({ length: 14 }, (_, i) => ({
  id: 't' + (i + 1),
  title: ['Site survey', 'Concept plans', 'Client brief', 'Structural drawings', 'Material board', 'Municipal approval', 'Lighting plan'][i % 7] + (i >= 7 ? ' (phase 2)' : ''),
  owner: ['Asha', 'Ravi', 'Meera'][i % 3],
  progress: { done: i % 6, of: 5, label: 'steps' }
}))

const cards = typeof location !== 'undefined' && /list=cards/.test(location.search)
const projectTasks = {
  kind: 'xeplr-screen', version: 1, id: 'project_tasks', name: 'Project tasks', units: 'fraction', aspect: 1.2, width: 900,
  nodes: [{ id: 'list', type: 'list', x: 0.02, y: 0.02, w: 0.96, h: 1.1, z: 1, props: {
    title: 'Tasks', rowsFrom: 'projectTasks', actions: [], rowOpen: true, editScreen: 'task_view', openIn: 'side', grow: true, pageSize: 20,
    ...(cards ? { layout: 'cards' } : {}),
    columns: [
      { field: 'title', label: 'Task' },
      { field: 'owner', label: 'Owner' },
      { field: 'progress', label: 'Done', display: 'progress', sortable: false }
    ] } }]
}

// The task's own screen: what it is, and a long body so the panel scrolls on its own.
const taskView = {
  kind: 'xeplr-screen', version: 1, id: 'task_view', name: 'Task', source: 'tasks', units: 'fraction', aspect: 1.6, width: 600,
  nodes: [{ id: 'about', type: 'details', x: 0.02, y: 0.02, w: 0.96, h: 1.5, z: 1, props: { title: 'About', detailsFrom: 'taskDetails' } }]
}

const api = {
  screens: { task_view: taskView },
  fetchRows: async () => { await wait(30); return { rows: TASKS } },
  fetchDetails: async ({ id }) => {
    await wait(30)
    const t = TASKS.find((x) => x.id === id) || { title: '?' }
    return { sections: [
      { kind: 'header', title: t.title, sub: 'Owner: ' + t.owner },
      { title: 'Notes', rows: Array.from({ length: 60 }, (_, i) => ({ label: 'Note ' + (i + 1), text: `${t.title}: line ${i + 1}` })) }
    ] }
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <div style={{ padding: '16px 12px' }}>
        <FactoryScreen document={projectTasks} record={{ id: 'p1' }} urlKey="tasks" {...api} />
      </div>
    </BrowserRouter>
  </StrictMode>
)
