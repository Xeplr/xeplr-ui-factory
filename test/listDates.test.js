import { test } from 'node:test'
import assert from 'node:assert/strict'
import { listCellText } from '../src/values.js'

test('a list cell reads a date as words; anything else as it is', () => {
  assert.equal(listCellText('2027-10-30'), '30 Oct 2027')
  assert.equal(listCellText('2026-10-27 15:02'), '27 Oct 2026, 3:02 pm')
  assert.equal(listCellText('2026-10-27T00:05:09.123'), '27 Oct 2026, 12:05 am')
  assert.equal(listCellText('Diwali'), 'Diwali')
  assert.equal(listCellText(12), 12)
  assert.equal(listCellText(null), null)
})

test('the stored value sorts by date — its words would sort by day of month', () => {
  const stored = ['2027-10-30', '2027-01-26', '2027-12-25', '2027-03-23']
  assert.deepEqual([...stored].sort().map(listCellText), ['26 Jan 2027', '23 Mar 2027', '30 Oct 2027', '25 Dec 2027'])
  assert.notDeepEqual(stored.map(listCellText).sort(), ['26 Jan 2027', '23 Mar 2027', '30 Oct 2027', '25 Dec 2027'])
})
