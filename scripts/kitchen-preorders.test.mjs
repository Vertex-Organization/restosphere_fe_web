import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const urls = new Map()
function moduleUrl(file) {
  file = path.resolve(file)
  if (urls.has(file)) return urls.get(file)
  const js = ts
    .transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
    })
    .outputText.replace(
      /from ['"](.+?)['"]/g,
      (_, spec) => `from '${moduleUrl(path.resolve(path.dirname(file), `${spec}.ts`))}'`,
    )
  const url = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
  urls.set(file, url)
  return url
}

const { buildPreorderBoard, preorderBadge } = await import(moduleUrl('src/api/kitchen/preorders.ts'))

const NOW = new Date('2026-12-10T10:00:00+07:00').getTime()
const at = (minutes) => new Date(NOW + minutes * 60000).toISOString()
const dish = (id, status, extra = {}) => ({
  id,
  menuItemId: `m-${id}`,
  name: `Món ${id}`,
  quantity: 1,
  note: '',
  status,
  version: 0,
  ...extra,
})
const booking = (id, startsAt, items, extra = {}) => ({
  id,
  code: `RS-${id}`,
  customer: 'Khách',
  guests: 2,
  tables: ['A1'],
  startsAt: at(startsAt),
  cookFrom: at(startsAt - 30),
  items,
  ...extra,
})

test('bookings are sorted by cook time and flagged due once the cook time has come', () => {
  const board = buildPreorderBoard(
    [booking('late', 90, [dish(1, 'WAITING')]), booking('soon', 20, [dish(2, 'WAITING')])],
    NOW,
  )
  assert.deepEqual(
    board.map((b) => b.id),
    ['soon', 'late'],
  )
  assert.equal(board[0].due, true)
  assert.equal(board[1].due, false)
  assert.equal(board[0].minutesToCook, -10)
  assert.equal(board[1].minutesToCook, 60)
})

test('a booking with nothing left to cook or hand over is dropped from the board', () => {
  const board = buildPreorderBoard(
    [
      booking('gone', 20, [dish(1, 'CANCELLED'), dish(2, 'REJECTED')]),
      booking('ready', 20, [dish(3, 'READY')]),
    ],
    NOW,
  )
  assert.deepEqual(
    board.map((b) => b.id),
    ['ready'],
  )
})

test('the booking summary counts dishes by state and is done when every live dish is ready', () => {
  const [one] = buildPreorderBoard(
    [booking('x', 20, [dish(1, 'WAITING'), dish(2, 'PREPARING'), dish(3, 'READY'), dish(4, 'REJECTED')])],
    NOW,
  )
  assert.deepEqual(one.counts, { WAITING: 1, PREPARING: 1, READY: 1 })
  assert.equal(one.allReady, false)
  const [done] = buildPreorderBoard(
    [booking('y', 20, [dish(5, 'READY'), dish(6, 'CANCELLED')])],
    NOW,
  )
  assert.equal(done.allReady, true)
})

test('a booking is late when the guest time has passed with dishes still not ready', () => {
  const [late] = buildPreorderBoard([booking('z', -5, [dish(1, 'PREPARING')])], NOW)
  assert.equal(late.overdue, true)
  const [fine] = buildPreorderBoard([booking('w', -5, [dish(2, 'READY')])], NOW)
  assert.equal(fine.overdue, false)
})

test('badge labels follow the kitchen state of a preorder dish', () => {
  assert.equal(preorderBadge('WAITING').label, 'Chờ làm')
  assert.equal(preorderBadge('PREPARING').tone, 'warning')
  assert.equal(preorderBadge('READY').tone, 'success')
  assert.equal(preorderBadge('REJECTED').tone, 'danger')
})
