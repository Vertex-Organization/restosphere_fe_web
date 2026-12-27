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
const { collectNewDishPopups, mergeDishPopups, totalPortions, cardTiming, NEW_DISH_POPUP_MS } =
  await import(asUrl(popupsJs))

const menuItems = [
  { id: 'm1', name: 'Tôm nướng', categoryId: 'seafood', imageUrl: '/tom.jpg' },
  { id: 'm2', name: 'Trà đá', categoryId: 'drink' },
]
const menuCategories = [
  { id: 'seafood', name: 'Hải sản' },
  { id: 'drink', name: 'Đồ uống' },
]
const item = (id, menuItemId, quantity, status = 'SUBMITTED') => ({
  id,
  menuItemId,
  quantity,
  status,
  name: menuItems.find((m) => m.id === menuItemId)?.name ?? '?',
})
const data = (items) => ({ items, menuItems, menuCategories })
const dish = (menuItemId, quantity) => ({ menuItemId, name: menuItemId, quantity })

test('the notice lasts two seconds', () => {
  assert.equal(NEW_DISH_POPUP_MS, 2000)
})

test('first load shows no notice', () => {
  assert.deepEqual(collectNewDishPopups(null, data([item('i1', 'm1', 2)]), 'all'), [])
})

test('only dishes not seen before and still waiting are collected', () => {
  const dishes = collectNewDishPopups(
    new Set(['i1']),
    data([item('i1', 'm1', 2), item('i2', 'm2', 3), item('i3', 'm1', 1, 'PREPARING')]),
    'all',
  )
  assert.deepEqual(
    dishes.map((d) => [d.name, d.quantity, d.imageUrl]),
    [['Trà đá', 3, undefined]],
  )
})

test('the same dish from several orders adds up into one entry', () => {
  const dishes = collectNewDishPopups(
    new Set(),
    data([item('i1', 'm1', 2), item('i2', 'm1', 1)]),
    'all',
  )
  assert.equal(dishes.length, 1)
  assert.equal(dishes[0].quantity, 3)
  assert.equal(dishes[0].imageUrl, '/tom.jpg')
})

test('dishes of another station are left out', () => {
  assert.deepEqual(collectNewDishPopups(new Set(), data([item('i1', 'm2', 1)]), 'grill'), [])
})

test('a new batch joins the notice, newest dish first', () => {
  const merged = mergeDishPopups([dish('a', 1), dish('b', 2)], [dish('c', 1), dish('a', 2)])
  assert.deepEqual(
    merged.map((d) => [d.menuItemId, d.quantity]),
    [
      ['a', 3],
      ['c', 1],
      ['b', 2],
    ],
  )
})

test('every dish is counted, none is folded into a +N', () => {
  const dishes = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => dish(id, 2))
  assert.equal(totalPortions(dishes), 12)
})

test('cards drop in and leave in order and all finish within two seconds', () => {
  for (const count of [1, 3, 8, 20]) {
    const timings = Array.from({ length: count }, (_, index) => cardTiming(index, count))
    for (let index = 1; index < count; index++) {
      assert.ok(timings[index].dropDelay >= timings[index - 1].dropDelay)
      assert.ok(timings[index].leaveDelay >= timings[index - 1].leaveDelay)
    }
    const last = timings[count - 1]
    assert.ok(last.dropDelay + 560 <= last.leaveDelay, `count ${count} lands before leaving`)
    assert.ok(last.leaveDelay + 240 <= NEW_DISH_POPUP_MS, `count ${count} leaves in time`)
  }
})
