import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const transpile = (file) =>
  ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText
const asUrl = (js) => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`

// newDishPopups.ts imports ./stations, which a data: URL cannot resolve, so inline it.
const stationsUrl = asUrl(transpile('src/api/kitchen/stations.ts'))
const popupsJs = transpile('src/api/kitchen/newDishPopups.ts').replace(
  /from ['"]\.\/stations['"]/,
  `from '${stationsUrl}'`,
)
const { collectNewDishPopups, visibleDishPopups, tablesLabel, NEW_DISH_POPUP_MS } = await import(
  asUrl(popupsJs)
)

const menuItems = [
  { id: 'm1', name: 'Tôm nướng', categoryId: 'seafood', imageUrl: '/tom.jpg' },
  { id: 'm2', name: 'Trà đá', categoryId: 'drink' },
]
const menuCategories = [
  { id: 'seafood', name: 'Hải sản' },
  { id: 'drink', name: 'Đồ uống' },
]
const orders = [
  { id: 'o1', tableCode: 'A1' },
  { id: 'o2', tableCode: 'B2' },
]
const item = (id, menuItemId, quantity, orderId = 'o1', status = 'SUBMITTED') => ({
  id,
  menuItemId,
  quantity,
  orderId,
  status,
  name: menuItems.find((m) => m.id === menuItemId)?.name ?? '?',
})
const data = (items) => ({ items, orders, menuItems, menuCategories })

test('popups last two seconds', () => {
  assert.equal(NEW_DISH_POPUP_MS, 2000)
})

test('first load shows no popups', () => {
  assert.deepEqual(collectNewDishPopups(null, data([item('i1', 'm1', 2)]), 'all'), [])
})

test('only dishes not seen before and still waiting pop up', () => {
  const popups = collectNewDishPopups(
    new Set(['i1']),
    data([item('i1', 'm1', 2), item('i2', 'm2', 3), item('i3', 'm1', 1, 'o1', 'PREPARING')]),
    'all',
  )
  assert.equal(popups.length, 1)
  assert.deepEqual(
    { name: popups[0].name, quantity: popups[0].quantity, tables: popups[0].tables },
    { name: 'Trà đá', quantity: 3, tables: ['A1'] },
  )
  assert.equal(popups[0].imageUrl, undefined)
})

test('the same dish from several tables is merged into one popup', () => {
  const popups = collectNewDishPopups(
    new Set(),
    data([item('i5', 'm1', 2, 'o1'), item('i4', 'm1', 1, 'o2')]),
    'all',
  )
  assert.equal(popups.length, 1)
  assert.equal(popups[0].quantity, 3)
  assert.deepEqual(popups[0].tables, ['A1', 'B2'])
  assert.equal(popups[0].key, 'i4+i5')
  assert.equal(popups[0].imageUrl, '/tom.jpg')
})

test('dishes of another station do not pop up', () => {
  const popups = collectNewDishPopups(new Set(), data([item('i1', 'm2', 1)]), 'grill')
  assert.deepEqual(popups, [])
})

test('at most three cards show, newest first, the rest are counted', () => {
  const list = [1, 2, 3, 4, 5].map((n) => ({ key: `k${n}`, quantity: n }))
  const { shown, hidden, hiddenQuantity } = visibleDishPopups(list)
  assert.deepEqual(
    shown.map((p) => p.key),
    ['k5', 'k4', 'k3'],
  )
  assert.equal(hidden, 2)
  assert.equal(hiddenQuantity, 3)
})

test('table label stays short', () => {
  assert.equal(tablesLabel([]), '')
  assert.equal(tablesLabel(['A1', 'B2']), 'Bàn A1, B2')
  assert.equal(tablesLabel(['A1', 'B2', 'C3']), '3 bàn')
})
