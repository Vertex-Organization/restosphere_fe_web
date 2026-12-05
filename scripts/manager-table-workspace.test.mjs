import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const dataUrl = (js) => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
const compile = (path) =>
  ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText
const labels = dataUrl(compile('../src/api/manager/labels.ts'))
const { groupWorkspaceTables, initialTableWorkspace } = await import(
  dataUrl(
    compile('../src/components/manager/tableWorkspaceData.ts').replace(
      '../../api/manager/labels',
      labels,
    ),
  )
)
const { makeFloorPlan, placeFloorGroups } = await import(
  dataUrl(
    compile('../src/components/manager/floorPlan.ts').replace('../../api/manager/labels', labels),
  )
)

const areas = [
  { id: 'terrace', name: 'Sân hiên', sortOrder: 3, active: false },
  { id: 'inside', name: 'Trong nhà', sortOrder: 1, active: true },
]
const tables = [
  { id: '10', code: 'A10', areaId: 'inside', status: 'OCCUPIED', seats: 4 },
  {
    id: '2',
    code: 'A2',
    areaId: 'inside',
    status: 'AVAILABLE',
    seats: 6,
    hasActiveReservation: true,
  },
  { id: '3', code: 'B03', areaId: 'deleted', status: 'CLEANING', seats: 2 },
]

test('the layout orders areas and table codes without hiding closed, empty or unknown areas', () => {
  const groups = groupWorkspaceTables(areas, tables, initialTableWorkspace)
  assert.deepEqual(
    groups.map(({ area, visible }) => [area?.id, visible.map(({ code }) => code)]),
    [
      ['inside', ['A2', 'A10']],
      ['terrace', []],
      [undefined, ['B03']],
    ],
  )
  assert.equal(groups[0].visible[0].hasActiveReservation, true)
  assert.equal(areas[0].id, 'terrace')
  assert.equal(tables[0].code, 'A10')
})

test('combined filters affect both views while keeping total counts per area', () => {
  const filtered = groupWorkspaceTables(areas, tables, {
    areaId: 'inside',
    query: ' a2 ',
    status: 'AVAILABLE',
  })
  assert.deepEqual(
    filtered.map(({ tables, visible }) => [tables.length, visible.map(({ id }) => id)]),
    [
      [2, ['2']],
      [0, []],
      [1, []],
    ],
  )
  assert.equal(
    groupWorkspaceTables(areas, tables, { areaId: '', query: 'a2', status: 'OCCUPIED' })[0].visible
      .length,
    0,
  )
})

test('reference codes keep their slots, including the two round tables in H', () => {
  const plan = (zone, ...codes) =>
    makeFloorPlan(
      zone,
      codes.map((code) => ({ code })),
    )
  const patio = plan('A', 'A01', 'A06', 'A09', 'A10')
  assert.deepEqual(
    patio.furniture.map(({ column, row, table }) => [column, row, table.code]),
    [
      [1, 1, 'A01'],
      [5, 1, 'A10'],
      [9, 2, 'A06'],
      [9, 3, 'A09'],
    ],
  )
  assert.deepEqual(
    plan('B', 'B06').furniture.map(({ column, row }) => [column, row]),
    [[9, 2]],
  )
  const indoor = plan('H', 'H03', 'H07', 'H08')
  assert.deepEqual(
    indoor.furniture.map(({ column, row, round }) => [column, row, Boolean(round)]),
    [
      [9, 1, false],
      [3, 3, true],
      [7, 3, true],
    ],
  )
})

test('unmapped rooms and tables beyond photo capacity can still be listed', () => {
  const makeGroup = (name) => ({ area: { name }, tables: [], visible: [] })
  const groupA = makeGroup('Khu A · Sân vườn')
  const groupB = makeGroup('Sân hiên')
  const groupH = makeGroup('Sảnh trong nhà')
  const extraRoom = makeGroup('Phòng riêng')
  const orphan = { area: null, tables: [], visible: [] }
  const { planned, outsidePlan } = placeFloorGroups([groupB, groupA, groupH, extraRoom, orphan])
  assert.equal(planned.get('A'), groupA)
  assert.equal(planned.get('B'), groupB)
  assert.equal(planned.get('H'), groupH)
  assert.deepEqual(outsidePlan, [extraRoom, orphan])
  const moved = makeFloorPlan('B', [{ code: 'H07' }, { code: 'B06' }])
  assert.deepEqual(
    moved.furniture.map(({ column, row }) => [column, row]),
    [
      [1, 1],
      [9, 2],
    ],
  )
  const full = makeFloorPlan(
    'B',
    ['B01', 'B02', 'B03', 'B04', 'B05', 'B06', 'B07'].map((code) => ({ code })),
  )
  assert.equal(full.furniture.length, 6)
  assert.deepEqual(full.outsidePlan, [{ code: 'B07' }])
})
