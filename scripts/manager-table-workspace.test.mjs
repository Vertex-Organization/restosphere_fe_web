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

test('saved slots ignore table codes and enforce the 4/4/12 footprints', () => {
  for (const [zone, limit] of [
    ['A', 4],
    ['B', 4],
    ['H', 12],
  ]) {
    const tables = Array.from({ length: limit + 1 }, (_, floorSlot) => ({
      code: `Renamed-${floorSlot}`,
      floorSlot,
    }))
    const plan = makeFloorPlan(zone, tables)
    assert.equal(plan.furniture.length, limit)
    assert.deepEqual(plan.outsidePlan, [tables[limit]])
    assert.deepEqual(makeFloorPlan(zone, [tables[2]]).furniture[0], plan.furniture[2])
  }
  const plan = makeFloorPlan('B', [{ code: 'A99', floorSlot: 3 }])
  assert.deepEqual(
    plan.furniture.map(({ column, row }) => [column, row]),
    [[7, 2]],
  )
})

test('zone identity survives renaming, sorting and filtering; legacy overflow stays visible', () => {
  const makeGroup = (name, floorZone) => ({ area: { name, floorZone }, tables: [], visible: [] })
  const groupA = makeGroup('Completely renamed', 1)
  const groupB = makeGroup('Khu A', 2)
  const groupH = makeGroup('Outside', 3)
  const extraRoom = makeGroup('Legacy', null)
  const orphan = { area: null, tables: [], visible: [] }
  const { planned, outsidePlan } = placeFloorGroups([groupB, groupH, groupA, extraRoom, orphan])
  assert.equal(planned.get('A'), groupA)
  assert.equal(planned.get('B'), groupB)
  assert.equal(planned.get('H'), groupH)
  assert.deepEqual(outsidePlan, [extraRoom, orphan])
  assert.equal(placeFloorGroups([groupB]).planned.get('B'), groupB)
  const invalid = [{ floorSlot: null }, { floorSlot: -1 }, { floorSlot: 4 }]
  assert.deepEqual(makeFloorPlan('A', invalid).outsidePlan, invalid)
  assert.equal(makeFloorPlan('A', [{ floorSlot: 0 }, { floorSlot: 0 }]).outsidePlan.length, 1)
})
