import assert from 'node:assert/strict'
import test from 'node:test'
import { menuPlacement } from '../src/components/shared/menuPlacement.ts'

const button = (left, top, width = 300, height = 44) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
})
const desktop = { width: 1536, height: 730 }

test('a list with room below opens under its button', () => {
  const place = menuPlacement(button(300, 100), 6, desktop)
  assert.equal(place.top, 148)
  assert.equal(place.bottom, undefined)
  assert.equal(place.left, 300)
})

test('a list near the bottom edge opens upwards', () => {
  const place = menuPlacement(button(300, 604), 6, desktop)
  assert.equal(place.top, undefined)
  assert.equal(place.bottom, 130)
  assert.ok(place.maxHeight >= 6 * 44)
})

test('a list never reaches past the screen, however long it is', () => {
  for (const view of [desktop, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
    for (let top = 0; top <= view.height - 44; top += 20) {
      const place = menuPlacement(button(16, top), 40, view)
      const end = (place.top ?? place.bottom) + place.maxHeight
      assert.ok(end <= view.height, `${view.width}x${view.height} at ${top}`)
      assert.ok(place.maxHeight >= view.height / 2 - 60)
    }
  }
})

test('a list by the right edge lines up with the right side of its button', () => {
  const place = menuPlacement(button(270, 100, 100), 4, { width: 390, height: 844 })
  assert.equal(place.left, undefined)
  assert.equal(place.right, 20)
  assert.ok(place.minWidth <= place.maxWidth)
})
