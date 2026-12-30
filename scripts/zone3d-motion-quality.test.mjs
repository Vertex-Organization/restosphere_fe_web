import assert from 'node:assert/strict'
import test from 'node:test'
import {
  frameWatch,
  LOWEST_LEVEL,
  motionRatio,
  startLevel,
} from '../src/components/sites/sea-crown/catering/zone3d/motionQuality.ts'

test('a fast graphics card keeps full quality while moving', () => {
  assert.equal(
    startLevel(() => 12),
    0,
  )
  assert.equal(motionRatio(0, 1.5), 1.5)
})

test('a slower card gets the sharpest lighter level it can draw smoothly', () => {
  assert.equal(
    startLevel((level) => [150, 40, 20, 12, 8, 5][level]),
    2,
  )
  assert.equal(
    startLevel(() => 5000),
    LOWEST_LEVEL,
  )
})

test('each level draws fewer pixels, and never more than the screen has', () => {
  for (let level = 1; level <= LOWEST_LEVEL; level++) {
    assert.ok(motionRatio(level, 1.5) < motionRatio(level - 1, 1.5))
    assert.ok(motionRatio(level, 0.6) <= 0.6)
  }
})

test('slow frames ask for a lower level, smooth ones do not', () => {
  const slow = frameWatch()
  assert.ok(Array.from({ length: 10 }, () => slow.tooSlow(60)).includes(true))
  const smooth = frameWatch()
  assert.ok(!Array.from({ length: 60 }, () => smooth.tooSlow(17)).includes(true))
})

test('one long frame after a change is ignored', () => {
  const watch = frameWatch()
  watch.tooSlow(900)
  assert.ok(!Array.from({ length: 30 }, () => watch.tooSlow(17)).includes(true))
  watch.reset()
  watch.tooSlow(900)
  assert.ok(!Array.from({ length: 30 }, () => watch.tooSlow(17)).includes(true))
})
