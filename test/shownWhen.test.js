import { test } from 'node:test'
import assert from 'node:assert/strict'
import { whenHolds, fieldShown } from '../src/shownWhen.js'
import { validateValues } from '../src/values.js'
import { validateDocument } from '../src/validateDocument.js'

const doc = (nodes) => ({ kind: 'xeplr-screen', version: 1, id: 's', name: 'S', units: 'fraction', aspect: 1, width: 1000, source: 't', nodes })
const field = (id, type, props) => ({ id, type, x: 0, y: 0, w: 1, h: 0.08, z: 1, props: { label: id, name: id, ...props } })

test('a field with when shows while the record matches — and is not checked while it does not', () => {
  const status = field('status', 'text', { required: true, when: [{ field: 'id', op: 'notEmpty' }] })
  assert.equal(whenHolds(status, {}), false, 'a new request: no status')
  assert.equal(whenHolds(status, { id: 'r1' }), true)
  assert.equal(fieldShown(field('plain', 'text'), {}, null), true)
  assert.deepEqual(validateValues(doc([status]), {}), {}, 'hidden: not required')
  assert.ok(validateValues(doc([status]), { id: 'r1' }).status, 'shown: required again')
})

test('hideIfOnlyOption: a choice of one, or none, or still loading, is not shown', () => {
  const person = field('staffId', 'dropdown', { hideIfOnlyOption: true, data: { source: 'function', function: 'f' } })
  assert.equal(fieldShown(person, {}, { loading: false, items: [{ id: 'me', name: 'Me' }] }), false)
  assert.equal(fieldShown(person, {}, { loading: true, items: [] }), false)
  assert.equal(fieldShown(person, {}, { loading: false, items: [{ id: 'a' }, { id: 'b' }] }), true)
})

test('checked: when is rules; hideIfOnlyOption a true/false on a choice, never required', () => {
  assert.ok(validateDocument(doc([field('a', 'text', { when: [{ field: 'id', op: 'notEmpty' }] })])).ok)
  const msgs = validateDocument(doc([
    field('b', 'text', { when: 'yes' }),
    field('c', 'text', { hideIfOnlyOption: true }),
    field('d', 'dropdown', { hideIfOnlyOption: true, required: true, data: { source: 'static', options: [{ id: 'x', name: 'X' }] } })
  ])).errors.map((e) => e.path + ' ' + e.message).join('\n')
  assert.match(msgs, /props\.when must be an array/)
  assert.match(msgs, /nodes\[1\]\.props\.hideIfOnlyOption only a dropdown/)
  assert.match(msgs, /nodes\[2\]\.props\.hideIfOnlyOption a required field cannot hide itself/)
})
