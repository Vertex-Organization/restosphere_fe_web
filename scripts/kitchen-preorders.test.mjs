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

const { buildPreorderBoard, buildPreorderDishes, mergeDishRows, preorderBadge } = await import(
  moduleUrl('src/api/kitchen/preorders.ts')
)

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

test('the preorder tab keeps only dishes still waiting for their cook time, soonest first', () => {
  const board = buildPreorderBoard(
    [booking('late', 90, [dish(1, 'WAITING')]), booking('soon', 40, [dish(2, 'WAITING')])],
    NOW,
  )
  assert.deepEqual(
    board.map((b) => b.id),
    ['soon', 'late'],
  )
  assert.equal(board[0].minutesToCook, 10)
  assert.equal(board[1].minutesToCook, 60)
})

test('a dish reaches the preorder tab or the ordinary tabs, never both', () => {
  const bookings = [
    booking('mix', 40, [dish('1', 'WAITING'), dish('2', 'PREPARING'), dish('3', 'READY')]),
    booking('due', 20, [dish('4', 'WAITING')]),
  ]
  const board = buildPreorderBoard(bookings, NOW)
  assert.deepEqual(
    board.map((b) => [b.id, b.items.map((i) => i.id)]),
    [['mix', ['1']]],
  )
  const dishes = buildPreorderDishes(bookings, NOW)
  assert.deepEqual(dishes.map((d) => [d.item.id, d.phase]).sort(), [
    ['2', 'preparing'],
    ['3', 'ready'],
    ['4', 'new'],
  ])
})

test('started early dishes leave the preorder tab and appear in the preparing tab', () => {
  const early = booking('early', 60, [dish(1, 'PREPARING', { startedAt: at(-5) })])
  assert.equal(buildPreorderBoard([early], NOW).length, 0)
  const [view] = buildPreorderDishes([early], NOW)
  assert.equal(view.phase, 'preparing')
  assert.equal(view.minutes, 5)
})

test('rejected and cancelled dishes appear nowhere', () => {
  const bookings = [booking('gone', 20, [dish(1, 'REJECTED'), dish(2, 'CANCELLED')])]
  assert.equal(buildPreorderBoard(bookings, NOW).length, 0)
  assert.equal(buildPreorderDishes(bookings, NOW).length, 0)
  const future = [booking('far', 90, [dish(3, 'REJECTED')])]
  assert.equal(buildPreorderBoard(future, NOW).length, 0)
  assert.equal(buildPreorderDishes(future, NOW).length, 0)
})

test('a dish whose cook time is exactly now is no longer upcoming', () => {
  const bookings = [booking('edge', 30, [dish(1, 'WAITING')])]
  assert.equal(buildPreorderBoard(bookings, NOW).length, 0)
  assert.equal(buildPreorderDishes(bookings, NOW)[0].phase, 'new')
})

test('a due dish turns late once it has waited long past its cook time', () => {
  const [fresh] = buildPreorderDishes([booking('a', 25, [dish(1, 'WAITING')])], NOW)
  assert.equal(fresh.tone, 'normal')
  const [stale] = buildPreorderDishes([booking('b', 10, [dish(2, 'WAITING')])], NOW)
  assert.equal(stale.minutes, 20)
  assert.equal(stale.tone, 'late')
})

test('preorder dishes are interleaved with ordinary dishes by time, pinned ones stay first', () => {
  const order = (id, submittedAt, pinned = false) => ({ item: { id }, submittedAt, pinned })
  const orders = [order('p', at(0), true), order('o1', at(-50)), order('o2', at(-10))]
  const preorders = buildPreorderDishes(
    [booking('x', 5, [dish('z', 'WAITING')]), booking('y', 40, [dish('w', 'PREPARING')])],
    NOW,
  )
  const rows = mergeDishRows(
    orders,
    preorders,
    (d) => d.submittedAt,
    (d) => d.pinned,
  )
  assert.deepEqual(
    rows.map((r) => `${r.kind}:${r.dish.item.id}`),
    ['order:p', 'order:o1', 'preorder:z', 'order:o2', 'preorder:w'],
  )
})

test('badge labels follow the kitchen state of a preorder dish', () => {
  assert.equal(preorderBadge('WAITING').label, 'Chờ làm')
  assert.equal(preorderBadge('PREPARING').tone, 'warning')
  assert.equal(preorderBadge('READY').tone, 'success')
  assert.equal(preorderBadge('REJECTED').tone, 'danger')
})
