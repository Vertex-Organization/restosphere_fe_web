import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const js = ts.transpileModule(
  readFileSync(new URL('../src/components/shared/imageCrop.ts', import.meta.url), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } },
).outputText
const { initialCrop, moveCrop, resizeCrop } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
)
const inside = (c, w, h) =>
  c.size > 0 && c.x >= -1e-9 && c.y >= -1e-9 && c.x + c.size <= w + 1e-9 && c.y + c.size <= h + 1e-9

test('initial crop is the largest centred square', () => {
  assert.deepEqual(initialCrop(1100, 1467), { x: 0, y: 183.5, size: 1100 })
  assert.deepEqual(initialCrop(800, 400), { x: 200, y: 0, size: 400 })
})

test('move stays inside the image', () => {
  const crop = { x: 100, y: 100, size: 300 }
  assert.deepEqual(moveCrop(crop, -999, 999, 1000, 800), { x: 0, y: 500, size: 300 })
})

test('every handle keeps a square inside bounds for extreme drags', () => {
  const w = 1000
  const h = 700
  for (const handle of ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']) {
    for (const [dx, dy] of [[-5000, -5000], [5000, 5000], [-5000, 5000], [5000, -5000], [20, -35]]) {
      const next = resizeCrop({ x: 300, y: 150, size: 300 }, handle, dx, dy, w, h)
      assert.ok(inside(next, w, h), `${handle} ${dx},${dy} -> ${JSON.stringify(next)}`)
      assert.ok(next.size >= 64)
    }
  }
})

test('corner resize keeps the opposite corner fixed', () => {
  const next = resizeCrop({ x: 100, y: 100, size: 200 }, 'se', 50, 50, 1000, 1000)
  assert.deepEqual(next, { x: 100, y: 100, size: 250 })
  const nw = resizeCrop({ x: 100, y: 100, size: 200 }, 'nw', -40, -40, 1000, 1000)
  assert.deepEqual(nw, { x: 60, y: 60, size: 240 })
})

test('edge resize keeps the crop centred on the other axis', () => {
  const next = resizeCrop({ x: 100, y: 100, size: 200 }, 'e', 100, 0, 1000, 1000)
  assert.deepEqual(next, { x: 100, y: 50, size: 300 })
})
