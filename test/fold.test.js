import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foldsOf, foldOpen, foldedIds, foldKey, newLabelOf } from '../src/fold.js'
import { validateDocument } from '../src/validateDocument.js'

const label = (id, props) => ({ id, type: 'label', x: 0, y: 0, w: 1, h: 0.05, z: 1, props: { text: id, ...props } })
const doc = (nodes) => ({ kind: 'xeplr-screen', version: 1, id: 's', name: 'S', units: 'fraction', aspect: 1, width: 1000, nodes })

test('a heading folds the controls it names; closed at first only when folded', () => {
  const h = label('how', { variant: 'heading', folds: ['a', 'b'] })
  assert.deepEqual(foldsOf(h), ['a', 'b'])
  assert.equal(foldsOf(label('a')), null)
  assert.equal(foldOpen(h, undefined), true, 'open at first')
  assert.equal(foldOpen(label('x', { folds: ['a'], folded: true }), undefined), false)
  assert.equal(foldOpen(h, false), false, 'what the person left wins')
  const nodes = [h, label('a'), label('b'), label('c')]
  assert.deepEqual([...foldedIds(nodes, () => false)], ['a', 'b'])
  assert.deepEqual([...foldedIds(nodes, () => true)], [])
  assert.equal(foldKey('leave_board', 'how'), 'xeplr-fold:leave_board:how')
})

test('folds are checked: ids on the screen, not itself, a label only; folded a true/false', () => {
  assert.ok(validateDocument(doc([label('how', { folds: ['a'] }), label('a')])).ok)
  const bad = validateDocument(doc([label('how', { folds: ['how', 'nope'], folded: 'yes' })]))
  const msgs = bad.errors.map((e) => e.path + ' ' + e.message).join('\n')
  assert.match(msgs, /folds\[0\] a heading cannot fold itself/)
  assert.match(msgs, /folds\[1\] no control "nope"/)
  assert.match(msgs, /folded must be true or false/)
})

test('a list\'s new button says its newLabel, else + New; checked', () => {
  assert.equal(newLabelOf({ newLabel: 'Apply for leave' }), 'Apply for leave')
  assert.equal(newLabelOf({}), '+ New')
  const list = (props) => ({ id: 'l', type: 'list', x: 0, y: 0, w: 1, h: 0.5, z: 1, props: { title: 'T', rowsFrom: 'f', columns: [{ field: 'a', label: 'A' }], ...props } })
  assert.ok(validateDocument(doc([list({ newLabel: 'Apply for leave' })])).ok)
  assert.match(validateDocument(doc([list({ newLabel: '' })])).errors.map((e) => e.message).join(), /words on the button/)
})
