import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tableForScreen } from '../src/tableSchema.js'
import { validateDocument } from '../src/validateDocument.js'

const doc = (data) => ({ kind: 'xeplr-screen', version: 1, id: 'leave_request_edit', name: 'L', units: 'fraction', aspect: 1, width: 1000, source: 'leave_requests',
  nodes: [{ id: 'staffId', type: 'dropdown', x: 0, y: 0, w: 1, h: 0.08, z: 1, props: { label: 'Person', name: 'staffId', data } }] })

test('a function choosing among a table\'s rows keeps the column a foreign key to it — switching to it changes nothing', () => {
  const before = tableForScreen(doc({ source: 'table', table: 'staff_members' }))
  const after = tableForScreen(doc({ source: 'function', function: 'leavePersonChoices', table: 'staff_members' }))
  const col = after.columns.find((c) => c.name === 'staffId')
  assert.equal(col.references, 'staff_members')
  assert.deepEqual(after.columns, before.columns, 'the same column: nothing to change, nothing refused')
  assert.ok(validateDocument(doc({ source: 'function', function: 'leavePersonChoices', table: 'staff_members' })).ok)
  assert.match(validateDocument(doc({ source: 'function', function: 'f', table: '' })).errors.map((e) => e.message).join(), /name the table/)
})
