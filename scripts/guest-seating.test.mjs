import assert from 'node:assert/strict'
import test from 'node:test'
import {
  normalizeGuestCount,
  previewTableGuests,
} from '../src/components/sites/sea-crown/catering/guestSeating.ts'

test('guest entry stays within the online booking range', () => {
  for (const [value, expected] of [
    [0, 1],
    [-5, 1],
    [1, 1],
    [8.6, 9],
    [30, 30],
    [31, 30],
    [200, 30],
    [NaN, 1],
    [Infinity, 1],
  ]) {
    assert.equal(normalizeGuestCount(value), expected)
  }
})

test('every group from 1 to 30 has an exact seat with at most ten guests per table', () => {
  for (let guests = 1; guests <= 30; guests++) {
    const tables = previewTableGuests(guests)
    assert.equal(
      tables.reduce((sum, count) => sum + count, 0),
      guests,
    )
    assert.ok(tables.every((count) => Number.isInteger(count) && count > 0 && count <= 10))
    assert.equal(tables.length, Math.ceil(guests / 10))
    assert.ok(Math.max(...tables) - Math.min(...tables) <= 1)
  }
})

test('large groups split evenly instead of leaving one person at a separate table', () => {
  assert.deepEqual(previewTableGuests(10), [10])
  assert.deepEqual(previewTableGuests(11), [6, 5])
  assert.deepEqual(previewTableGuests(20), [10, 10])
  assert.deepEqual(previewTableGuests(21), [7, 7, 7])
  assert.deepEqual(previewTableGuests(30), [10, 10, 10])
})
