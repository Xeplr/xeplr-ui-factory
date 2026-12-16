import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { FactoryScreen } from '../src/index.js'
import './dev.css'

// A LIST IN A BOX OF ITS OWN (dev/listbox.html): placed on the canvas (no
// `grow`), its rows taller and wider than the box — a table list
// (?kind=table, the default) or one fed by a function (?kind=fed);
// ?grow=1 makes it grow with its rows instead. test/listBox.check.js.
const q = new URLSearchParams(location.search)
const fed = q.get('kind') === 'fed'
const NOTE = 'Operations & Data Analytics – 2+ years; MBA Business Analytics; transitioned to Product; a long note that wraps over many lines'
const PEOPLE = Array.from({ length: 30 }, (_, i) => ({ id: 'p' + (i + 1), name: 'Candidate ' + (i + 1), email: 'candidate' + (i + 1) + '@example.com', notes: NOTE, city: 'Bengaluru', stage: 'Pending', owner: 'Rhea', source: 'Referral', phone: '+91 98765 43210', company: 'Acme Analytics Private Limited', role: 'Senior Data Analyst', joined: '2024-04-01', salary: '14,00,000', notice: '30 days', linkedin: 'linkedin.com/in/candidate-' + (i + 1) }))
const COLUMNS = ['name', 'email', 'notes', 'city', 'stage', 'owner', 'source', 'phone', 'company', 'role', 'joined', 'salary', 'notice', 'linkedin'].map((f) => ({ field: f, label: f[0].toUpperCase() + f.slice(1) }))

const doc = {
  kind: 'xeplr-screen', version: 1, id: 'people_list', name: 'People', units: 'fraction', aspect: 1, width: 900,
  ...(fed ? {} : { source: 'people' }),
  nodes: [{ id: 'list', type: 'list', x: 0.04, y: 0.04, w: 0.92, h: 0.6, z: 1, props: {
    title: 'People', pageSize: 10, actions: [], columns: COLUMNS,
    ...(fed ? { rowsFrom: 'peopleRows' } : {}),
    ...(q.get('grow') === '1' ? { grow: true } : {})
  } }]
}

const api = {
  fetchRecords: async () => PEOPLE,
  fetchRows: async () => ({ rows: PEOPLE })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <div style={{ padding: '16px 12px' }}>
        <FactoryScreen document={doc} {...api} />
      </div>
    </BrowserRouter>
  </StrictMode>
)
