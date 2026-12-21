import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { FactoryScreen } from '../src/index.js'
import './dev.css'

// WORDS WITH {{values}} in a form (dev/values.html): a column's value, made of
// the call's values and plain words — the Slack designer's box in a screen
// (insertValues). Its values depend on the action chosen. Faked in memory.

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
window.__saved = []
window.__asked = []

const doc = {
  kind: 'xeplr-screen', version: 1, id: 'column_edit', name: 'Column', source: 'columns', units: 'fraction', aspect: 0.45, width: 800,
  nodes: [
    { id: 'columnName', type: 'dropdown', x: 0.04, y: 0.1, w: 0.4475, h: 0.18, z: 1, props: { name: 'columnName', label: 'Column', required: true, data: { source: 'static', options: [{ id: 'name', name: 'name' }, { id: 'source', name: 'source' }] } } },
    { id: 'value', type: 'text', x: 0.5125, y: 0.1, w: 0.4475, h: 0.18, z: 2, props: { name: 'value', label: 'Value', required: true, placeholder: 'e.g. {{first_name}} {{last_name}}, or CheckOutDrop', insertValues: { function: 'callValues', dependsOn: ['actionId'] } } },
    { id: 'actionId', type: 'text', x: 0.04, y: 0.4, w: 0.4475, h: 0.18, z: 3, props: { name: 'actionId', label: 'Action', hidden: true } }
  ]
}

const api = {
  fetchFieldOptions: async (q) => {
    window.__asked.push({ field: q.field, values: q.values })
    await wait(30)
    return [{ id: 'first_name', name: 'e.g. Vikas' }, { id: 'last_name', name: 'e.g. Bhandari' }, { id: 'billing_address.city', name: 'e.g. Pune' }, { id: 'mtId1', name: 'from the address, e.g. acme' }]
  },
  onSave: async (values) => { window.__saved.push(values); return { id: 'c1', ...values } }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <div style={{ maxWidth: 900, margin: '24px auto', padding: '0 12px' }}>
      <FactoryScreen document={doc} record={{ actionId: 'a1', columnName: 'name', value: '' }} {...api} />
    </div>
  </StrictMode>
)
