import assert from 'node:assert/strict'
import test from 'node:test'
import { tableView } from '../src/components/sites/sea-crown/catering/zone3d/tableView.ts'

const area = { x1: 0, x2: 12, z1: 0, z2: 10 }
const table = { code: 'A1', seats: 4, x: 6, z: 5, w: 1.1, d: 1.1, turn: 0 }
const always = () => true

test('looks at the chosen table from the side the guest is on', () => {
  const { eye, target } = tableView(table, { x: 6, z: 20 }, area, always)
  assert.deepEqual([target[0], target[2]], [6, 5])
  assert.ok(Math.abs(eye[0] - 6) < 0.01)
  assert.ok(eye[2] > 5)
})

test('stays inside the zone for a table in the corner', () => {
  const corner = { ...table, x: 1, z: 1 }
  const { eye } = tableView(corner, { x: -10, z: -10 }, area, always)
  assert.ok(eye[0] >= 0 && eye[0] <= 12 && eye[2] >= 0 && eye[2] <= 10)
})

test('goes around when something stands in the way', () => {
  const { eye } = tableView(table, { x: 6, z: 20 }, area, (e) => e[2] < 5)
  assert.ok(eye[2] < 5)
})

test('still returns a spot when no side is free', () => {
  const tiny = { x1: 5.9, x2: 6.1, z1: 4.9, z2: 5.1 }
  const { eye } = tableView(table, { x: 6, z: 20 }, tiny, () => false)
  assert.ok(eye.every(Number.isFinite))
  assert.ok(eye[2] <= 5.1)
})
