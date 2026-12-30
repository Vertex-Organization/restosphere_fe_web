import assert from 'node:assert/strict'
import test from 'node:test'
import { gardenSpots } from '../src/components/sites/sea-crown/catering/zone3d/gardenSpots.ts'

const area = { x: 2.4, z: 2.4, w: 8.6, d: 5 }
const closest = (spots) =>
  Math.min(
    ...spots.flatMap((a, i) => spots.slice(i + 1).map((b) => Math.hypot(a.x - b.x, a.z - b.z))),
  )
const inside = (s) => s.x >= 2.4 && s.x <= 11 && s.z >= 2.4 && s.z <= 7.4

test('tables with room around them stand exactly where the plan has them', () => {
  const plan = [
    { x: 4, z: 3 },
    { x: 9.8, z: 4.9 },
    { x: 5, z: 7 },
  ]
  assert.deepEqual(gardenSpots(plan, area), plan)
})

test('a table in a planter moves only to the edge of the seating area', () => {
  assert.deepEqual(gardenSpots([{ x: 0.2, z: 5 }], area), [{ x: 2.4, z: 5 }])
})

test('tables too close together, or on the same spot, are moved apart', () => {
  for (const plan of [
    [
      { x: 6, z: 5 },
      { x: 6.5, z: 5 },
    ],
    [
      { x: 0, z: 0 },
      { x: 0, z: 0 },
      { x: 1, z: 0 },
    ],
  ]) {
    const spots = gardenSpots(plan, area)
    assert.ok(closest(spots) > 2.2, String(closest(spots)))
    assert.ok(spots.every(inside))
  }
})

test('a crowded garden still ends, with every table inside', () => {
  const spots = gardenSpots(
    Array.from({ length: 30 }, () => ({ x: 6, z: 5 })),
    area,
  )
  assert.equal(spots.length, 30)
  assert.ok(spots.every(inside))
})
