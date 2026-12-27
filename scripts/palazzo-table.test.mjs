import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getActiveCourse,
  getPalazzoTableMetrics,
  getPlateOpacity,
  getPlateSpacing,
  getPlateTop,
  normalizeAngle,
  PALAZZO_STEP,
} from '../src/components/sites/sea-crown/palazzoTableMath.ts'

test('normalizes pointer deltas across the -180/180 boundary', () => {
  assert.equal(normalizeAngle(358), -2)
  assert.equal(normalizeAngle(-358), 2)
  assert.equal(normalizeAngle(45), 45)
})

test('maps each snapped table angle to the matching course', () => {
  for (let index = 0; index < 8; index += 1) {
    assert.equal(getActiveCourse(-index * PALAZZO_STEP), index)
  }
  assert.equal(getActiveCourse(-8 * PALAZZO_STEP), 0)
})

for (const [width, height] of [
  [1440, 900],
  [390, 844],
  [768, 1024],
]) {
  test(`only the served plate shows once settled, at ${width} by ${height}`, () => {
    const m = getPalazzoTableMetrics(width, height)
    const spacing = getPlateSpacing(m)
    assert.equal(getPlateOpacity(0, m), 1)
    assert.equal(getPlateOpacity(spacing, m), 0)
    assert.equal(getPlateOpacity(-spacing, m), 0)
  })

  test(`a leaving plate stays solid until it nears the top edge, at ${width} by ${height}`, () => {
    const m = getPalazzoTableMetrics(width, height)
    const spacing = getPlateSpacing(m)
    for (let offset = 0; offset <= spacing; offset += 1) {
      const top = getPlateTop(offset, m)
      const opacity = getPlateOpacity(offset, m)
      if (top >= 0.15 * m.plateSize) assert.equal(opacity, 1, `offset ${offset}`)
      if (top <= -0.35 * m.plateSize) assert.equal(opacity, 0, `offset ${offset}`)
    }
    // Halfway through a turn the leaving plate is still fully visible.
    assert.equal(getPlateOpacity(spacing / 2, m), 1)
  })
}

for (const [width, height] of [
  [1440, 900],
  [1280, 820],
  [390, 844],
  [768, 1024],
]) {
  test(`hangs the table from the top, centred, at ${width} by ${height}`, () => {
    const m = getPalazzoTableMetrics(width, height)
    assert.equal(m.frontAngle, 90)
    assert.equal(m.centerX, width / 2)
    // The table's centre is above the middle, so only its lower half shows.
    assert.ok(m.centerY < height / 2)
    const plateCentre = m.centerY + m.orbitRadius
    // The served plate sits clear of an ~88px header.
    assert.ok(plateCentre - (m.plateSize * 1.05) / 2 > 88)
    // The dish copy starts below the plate and leaves room for the dish strip.
    assert.ok(m.copyTop > plateCentre + m.plateSize / 2)
    assert.ok(m.copyTop < height * 0.56)
  })
}

test('uses the wide layout from 1000px', () => {
  assert.equal(getPalazzoTableMetrics(999, 800).compact, true)
  assert.equal(getPalazzoTableMetrics(1000, 800).compact, false)
})
