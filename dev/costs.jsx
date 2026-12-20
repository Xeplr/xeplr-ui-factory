import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { FactoryScreen, createScreen, addControl, setNodeProperty } from '../src/index.js'
import './dev.css'

// AN ORDER'S COSTS, on their own (dev/costs.html): the details panel's Costs
// section with Remove on each line (rowButtons), its items opening their page,
// and a Costs button whose kind is one press (display: radio) and whose trip
// starts on the only one there is. Everything is faked in memory.

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const state = { trips: [{ id: '1', label: 'Trip 1 · Sent to the customer' }], lines: [
  { id: 'c1', text: 'Shipping ₹80 — Going out' }, { id: 'c2', text: 'Box ₹25 — Medium box' }] }
window.__pressed = []

let doc = createScreen({ id: 'order_view', name: 'Order', source: 'orders' })
const d = addControl(doc, 'details'); doc = d.document
doc = setNodeProperty(doc, d.node.id, 'props.detailsFrom', 'orderView')
doc = setNodeProperty(doc, d.node.id, 'props.rowButtons', [{ id: 'remove-cost', label: 'Remove', action: 'removeOrderCost', variant: 'danger',
  ask: { title: 'Remove a cost', message: 'Added by mistake: it goes, and the totals follow.', note: 'Why (optional)', fields: [{ name: 'lineId', label: 'Cost', type: 'choice', required: true, optionsFrom: 'orderCostLines' }] } }])
const b = addControl(doc, 'buttons'); doc = b.document
doc = setNodeProperty(doc, b.node.id, 'props.buttons', [{ id: 'costs', label: 'Costs', action: 'editOrderCosts', ask: { title: 'Add a cost', confirm: 'Add cost', wide: true, columns: 2, fields: [
  { name: 'kind', label: 'Cost', type: 'choice', display: 'radio', required: true, options: [{ value: 'shipping', label: 'Shipping' }, { value: 'box', label: 'Box' }, { value: 'return', label: 'Return' }, { value: 'damage', label: 'Damage' }, { value: 'invoice', label: 'Courier invoice' }, { value: 'other', label: 'Other' }] },
  { name: 'tripNo', label: 'Trip', type: 'choice', display: 'radio', required: true, optionsFrom: 'orderCostTrips', fill: 'currentTripNo', newRow: true },
  { name: 'amount', label: 'Amount', type: 'number', unit: '₹', required: true, min: 0, newRow: true },
  { name: 'forWhat', label: 'What it was for (optional)', type: 'text' }] } }])
doc = { ...doc, nodes: doc.nodes.map((n, i) => ({ ...n, y: i * 0.9, h: i === 0 ? 0.8 : 0.1 })) }

const api = {
  fetchDetails: async () => { await wait(40); return { sections: [
    { kind: 'journey', selected: 2, tabs: [
      { label: 'Trip 1 · To the customer', steps: [{ label: 'Placed', at: '1 Dec', done: true }, { label: 'Shipped', at: '2 Dec', done: true }, { label: 'Delivered', at: '4 Dec', done: true }] },
      { label: 'Trip 2 · Coming back', sub: 'AWB R1', steps: [{ label: 'AWB given', at: '6 Dec', done: true }, { label: 'On its way back', at: '7 Dec', done: true }, { label: 'Received at the warehouse', at: '9 Dec', done: true }] },
      { label: 'Trip 3 · Sending again', steps: [{ label: 'Added', at: '9 Dec', done: true }, { label: 'Ready to pack', at: '', done: false }, { label: 'Packed', done: false }, { label: 'Shipped', done: false }, { label: 'Delivered', done: false }] }
    ] },
    { title: 'Items (1)', items: [{ name: 'Geo Twist Candle Holder', detail: 'Small · GAD1536 · ₹7,540\n1 delivered · ⚠ 1 broken — not decided', qty: 1, href: 'https://gharart.com/products/geo-twist' }] },
    { title: 'Costs (₹105)', rows: state.lines.map((l) => ({ label: 'Trip 1', text: l.text, button: { id: 'remove-cost', values: { lineId: l.id }, title: 'Remove ' + l.text.split(' — ')[0] + '?' } })) }
  ] } },
  buttonOptions: async ({ field }) => { await wait(30); return field === 'tripNo' ? state.trips : state.lines.map((l) => ({ id: l.id, label: l.text })) },
  pressButton: async (p) => { await wait(40); window.__pressed.push(p); if (p.button === 'remove-cost') state.lines = state.lines.filter((l) => l.id !== p.values.lineId); return { message: 'Done' } }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <div style={{ maxWidth: 900, margin: '24px auto', padding: '0 12px' }}>
      <FactoryScreen document={doc} record={{ id: 'o1', currentTripNo: null }} {...api} onButtonDone={() => {}} />
    </div>
  </StrictMode>
)
