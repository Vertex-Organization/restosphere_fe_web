import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const source = fs.readFileSync(
  new URL('../src/components/manager/floorLayout.ts', import.meta.url),
  'utf8',
)
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
}).outputText
const f = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)

const areas = [
  { id: 'a', name: 'Khu A', active: true, sortOrder: 1, floorZone: 1 },
  { id: 'h', name: 'Khu H', active: true, sortOrder: 2, floorZone: 3 },
  { id: 'n', name: 'Khu mới', active: true, sortOrder: 3, floorZone: null },
]
const table = (id, extra = {}) => ({
  id,
  code: id.toUpperCase(),
  areaId: 'a',
  seats: 4,
  status: 'AVAILABLE',
  floorSlot: 0,
  ...extra,
})

test('legacy slots keep their old place until the plan is saved', () => {
  const draft = f.draftFrom(areas, [
    table('a01'),
    table('a04', { floorSlot: 3 }),
    table('h01', { areaId: 'h', floorSlot: 5 }),
  ])
  const [a01, a04, h01] = draft.tables
  // Zone A: 2 columns × 2 rows inside x 6.7–31.6, y 16–40.3.
  assert.deepEqual([a01.x, a01.y], [12.93, 22.08])
  assert.deepEqual([a04.x, a04.y], [25.38, 34.23])
  // Zone H: 4 columns × 3 rows; slot 5 is column 2, row 2.
  assert.deepEqual([h01.x, h01.y], [55.95, 57.2])
  assert.equal(a01.shape, 'RECT')
  // Saved plans win over slots; zoneless areas get their own region.
  const saved = f.draftFrom(areas, [
    table('a01', { plan: { x: 50, y: 50, w: 6, h: 6, rotation: 90, shape: 'ROUND' } }),
  ])
  assert.deepEqual(saved.tables[0].x, 50)
  assert.deepEqual(saved.areas[2], {
    id: 'n',
    name: 'Khu mới',
    active: true,
    capacity: 6,
    x: 68,
    y: 6,
    w: 28,
    h: 26,
  })
})

test('an untouched plan saves nothing; edits are sent once', () => {
  const base = f.draftFrom(areas, [table('a01'), table('a02', { floorSlot: 1 })])
  assert.equal(f.changeCount(f.savePayload(base, base)), 0)
  const moved = f.moveTables(base, new Set(['a01']), 10.3, 0, 1)
  const payload = f.savePayload(base, moved)
  assert.equal(payload.tables.length, 1)
  assert.equal(payload.tables[0].id, 'a01')
  assert.equal(payload.tables[0].x, 23)
})

test('snapping, staying on the plan and joining the area under the table', () => {
  const base = f.draftFrom(areas, [table('a01')])
  const far = f.moveTables(base, new Set(['a01']), 500, 500, 1)
  assert.deepEqual([far.tables[0].x, far.tables[0].y], [97.6, 97.7])
  // Dropped inside Khu H (x 33–94.2, y 40–74.4).
  const intoH = f.moveTables(base, new Set(['a01']), 40, 30, 1)
  assert.equal(intoH.tables[0].areaId, 'h')
  // Dropped outside every area keeps its area.
  const outside = f.moveTables(base, new Set(['a01']), 0, -20, 1)
  assert.equal(outside.tables[0].areaId, 'a')
})

test('group moves use the drag origin, so a drag never drifts', () => {
  const base = f.draftFrom(areas, [table('a01'), table('a02', { floorSlot: 1 })])
  const keys = new Set(['a01', 'a02'])
  let draft = base
  for (const step of [1, 2, 3]) draft = f.moveTables(draft, keys, step, 0, 0, base)
  assert.equal(draft.tables[0].x, base.tables[0].x + 3)
  assert.equal(draft.tables[1].x, base.tables[1].x + 3)
})

test('busy tables move but are never deleted', () => {
  const base = f.draftFrom(areas, [
    table('a01', { sessionId: 's1' }),
    table('a02', { floorSlot: 1 }),
  ])
  const { draft, kept } = f.removeTables(base, new Set(['a01', 'a02']))
  assert.deepEqual(kept, ['A01'])
  assert.deepEqual(draft.deleted, ['a02'])
  assert.deepEqual(
    draft.tables.map((t) => t.code),
    ['A01'],
  )
})

test('palette tables get the next free code of their area and must land in an area', () => {
  const base = f.draftFrom(areas, [
    table('a01', { code: 'A01' }),
    table('a02', { code: 'A02', floorSlot: 1 }),
  ])
  const added = f.addTable(base, f.TABLE_TEMPLATES[3], 20, 30, 1)
  assert.equal(added.error, '')
  const t = added.draft.tables.at(-1)
  assert.deepEqual([t.code, t.seats, t.shape, t.areaId], ['A03', 4, 'ROUND', 'a'])
  assert.equal(f.savePayload(base, added.draft).created.length, 1)
  assert.match(f.addTable(base, f.TABLE_TEMPLATES[0], 50, 5, 1).error, /khu vực/)
  const copy = f.duplicateTables(added.draft, new Set([t.key]))
  assert.equal(copy.draft.tables.at(-1).code, 'A04')
})

test('moving an area carries its tables', () => {
  const base = f.draftFrom(areas, [table('a01')])
  const moved = f.moveArea(base, 'a', 5, 5, 1)
  assert.deepEqual([moved.areas[0].x, moved.areas[0].y], [12, 21])
  assert.equal(moved.tables[0].x, base.tables[0].x + 5.3)
})

test('validation mirrors the server', () => {
  const base = f.draftFrom(areas, [table('a01'), table('a02', { floorSlot: 1 })])
  assert.equal(f.draftError(base), '')
  const dup = f.updateTables(base, new Set(['a02']), (t) => ({ ...t, code: 'A01' }))
  assert.match(f.draftError(dup), /trùng: A01/)
  const seats = f.updateTables(base, new Set(['a02']), (t) => ({ ...t, seats: 21 }))
  assert.match(f.draftError(seats), /số ghế/)
})

test('undo and redo walk the history', () => {
  const base = f.draftFrom(areas, [table('a01')])
  let h = f.historyOf(base)
  h = f.commit(h, f.moveTables(base, new Set(['a01']), 2, 0, 1))
  h = f.commit(h, f.moveTables(h.present, new Set(['a01']), 2, 0, 1))
  const end = h.present.tables[0].x
  h = f.undo(f.undo(h))
  assert.equal(h.present, base)
  h = f.redo(f.redo(h))
  assert.equal(h.present.tables[0].x, end)
  assert.equal(f.commit(h, h.present), h)
})

test('rotation snaps to 15 degrees unless free', () => {
  assert.equal(f.normalizeRotation(52), 45)
  assert.equal(f.normalizeRotation(-10), 345)
  assert.equal(f.normalizeRotation(52, true), 52)
})

test('areas hold 6 tables, the large zone 12', () => {
  const six = Array.from({ length: 6 }, (_, i) => table(`a0${i + 1}`, { floorSlot: i }))
  const draft = f.draftFrom(areas, six)
  assert.deepEqual(
    draft.areas.map((a) => a.capacity),
    [6, 12, 6],
  )
  // The two new slots of a small zone sit in its middle column.
  assert.deepEqual([draft.tables[4].x, draft.tables[5].y], [19.15, 34.23])
  const full = f.addTable(draft, f.TABLE_TEMPLATES[0], 15, 25, 0)
  assert.equal(full.draft, draft)
  assert.match(full.error, /đủ 6 bàn/)
  assert.deepEqual(f.duplicateTables(draft, new Set(['a01'])).keys, [])
  // Moving a seventh table in is caught before saving.
  const crowded = f.draftFrom(areas, [...six, table('h01', { areaId: 'h', floorSlot: 0 })])
  const moved = f.updateTables(crowded, new Set(['h01']), (t) => ({ ...t, areaId: 'a' }))
  assert.match(f.draftError(moved), /tối đa 6/)
})
