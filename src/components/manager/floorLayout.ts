// Pure floor plan model for the manager editor. Coordinates are percentages of the floor
// image: tables by center and size, areas by top-left corner and size. Tables saved before the
// free-form editor have no plan yet and are placed from their legacy zone slot.

export type TableShape = 'RECT' | 'ROUND'

export interface PlanBox {
  x: number
  y: number
  w: number
  h: number
}

export interface TablePlan extends PlanBox {
  rotation: number
  shape: TableShape
}

/** The fields of the manager data this module reads, so it stays testable on its own. */
export interface SourceArea {
  id: string
  name: string
  active: boolean
  sortOrder: number
  floorZone?: number | null
  plan?: PlanBox | null
}

export interface SourceTable {
  id: string
  code: string
  areaId: string
  seats: number
  status: string
  sessionId?: string
  hasActiveReservation?: boolean
  floorSlot?: number | null
  plan?: TablePlan | null
}

export interface DraftTable extends TablePlan {
  /** Stable key: the table id, or `new-…` for tables added in this session. */
  key: string
  id?: string
  code: string
  seats: number
  areaId: string
  /** Serving, being cleaned or held: may move, but keeps its code and seats and is not deleted. */
  busy: boolean
}

export interface DraftArea extends PlanBox {
  id: string
  name: string
  active: boolean
  /** Most tables the area may hold (6, or 12 for zone 3), as TableServiceImpl.capacity. */
  capacity: number
}

export interface FloorDraft {
  areas: DraftArea[]
  tables: DraftTable[]
  /** Ids of saved tables removed in this session. */
  deleted: string[]
}

export const MAX_SEATS = 20
export const TABLE_SIZE = { w: 4.8, h: 4.6 }
const MIN_TABLE = 1.5
const MAX_TABLE = 40
const MIN_AREA = 4

/** Dining regions of the built-in floor image for areas made before the editor (zones 1–3). */
/** Slot center: x in twelfths of the frame width, then row and row count. */
type Spot = [x12: number, row: number, rows: number]
const grid = (columns: number[], rows: number): Spot[] =>
  Array.from({ length: rows }, (_, row) =>
    columns.map((column): Spot => [column - 1 + 6 / columns.length, row, rows]),
  ).flat()
// Zones 1 and 2 keep their first four corners and add slots 4 and 5 in the middle column.
const smallZone: Spot[] = [...grid([1, 7], 2), [6, 0, 2], [6, 1, 2]]

/** Legacy zone frames and their slot centers. */
export const LEGACY_ZONES: Record<number, PlanBox & { spots: Spot[] }> = {
  1: { x: 6.7, y: 16, w: 24.9, h: 24.3, spots: smallZone },
  2: { x: 6.4, y: 57, w: 19.9, h: 28.5, spots: smallZone },
  3: { x: 33, y: 40, w: 61.2, h: 34.4, spots: grid([1, 4, 7, 10], 3) },
}

export const areaCapacity = (floorZone?: number | null) => (floorZone === 3 ? 12 : 6)

const round2 = (value: number) => Math.round(value * 100) / 100
export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))
export const snapTo = (value: number, step: number) =>
  step > 0 ? round2(Math.round(value / step) * step) : round2(value)

export const isBusy = (table: SourceTable) =>
  !!table.sessionId ||
  !!table.hasActiveReservation ||
  table.status === 'OCCUPIED' ||
  table.status === 'CLEANING'

/** Region for an area without a saved plan: its legacy zone, else a free spot in a 3-column grid. */
export function defaultRegion(area: SourceArea, index: number): PlanBox {
  const zone = area.floorZone ? LEGACY_ZONES[area.floorZone] : undefined
  if (zone) return { x: zone.x, y: zone.y, w: zone.w, h: zone.h }
  return { x: 4 + (index % 3) * 32, y: 6 + (Math.floor(index / 3) % 3) * 31, w: 28, h: 26 }
}

/** Legacy slot center inside the zone frame, or null when the table has no usable slot. */
function legacySlot(area: SourceArea | undefined, slot: number | null | undefined) {
  const zone = area?.floorZone ? LEGACY_ZONES[area.floorZone] : undefined
  const spot = zone && slot != null ? zone.spots[slot] : undefined
  if (!zone || !spot) return null
  const [x12, row, rows] = spot
  return {
    x: round2(zone.x + (zone.w * x12) / 12),
    y: round2(zone.y + (zone.h * (row + 0.5)) / rows),
  }
}

/** Next free spot in a simple grid inside the region, for tables with no place yet. */
export function spotInRegion(region: PlanBox, index: number): { x: number; y: number } {
  const columns = Math.max(1, Math.floor(region.w / (TABLE_SIZE.w * 1.8)))
  const column = index % columns
  const row = Math.floor(index / columns)
  return {
    x: round2(region.x + TABLE_SIZE.w * 0.9 + column * TABLE_SIZE.w * 1.8),
    y: round2(clamp(region.y + TABLE_SIZE.h * 1.2 + row * TABLE_SIZE.h * 2, 0, 100 - TABLE_SIZE.h)),
  }
}

export function draftFrom(areas: SourceArea[], tables: SourceTable[]): FloorDraft {
  const sorted = [...areas].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name),
  )
  const draftAreas = sorted.map((area, index) => ({
    id: area.id,
    name: area.name,
    active: area.active,
    capacity: areaCapacity(area.floorZone),
    ...(area.plan ?? defaultRegion(area, index)),
  }))
  const regionOf = new Map(draftAreas.map((area) => [area.id, area]))
  const byId = new Map(areas.map((area) => [area.id, area]))
  const unplaced = new Map<string, number>()
  const draftTables = tables.map((table): DraftTable => {
    const base = {
      key: table.id,
      id: table.id,
      code: table.code,
      seats: table.seats,
      areaId: table.areaId,
      busy: isBusy(table),
    }
    if (table.plan) return { ...base, ...table.plan }
    let center = legacySlot(byId.get(table.areaId), table.floorSlot)
    if (!center) {
      const region = regionOf.get(table.areaId) ?? { x: 2, y: 2, w: 96, h: 20 }
      const index = unplaced.get(table.areaId) ?? 0
      unplaced.set(table.areaId, index + 1)
      center = spotInRegion(region, index)
    }
    return { ...base, ...center, ...TABLE_SIZE, rotation: 0, shape: 'RECT' }
  })
  return { areas: draftAreas, tables: draftTables, deleted: [] }
}

/** Keeps a table's center on the plan. */
export const keepOnPlan = (table: DraftTable): DraftTable => ({
  ...table,
  x: round2(clamp(table.x, table.w / 2, 100 - table.w / 2)),
  y: round2(clamp(table.y, table.h / 2, 100 - table.h / 2)),
})

/** Smallest area whose region contains the point; null outside every area. */
export function areaAt(areas: DraftArea[], x: number, y: number) {
  return (
    areas
      .filter((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h)
      .sort((a, b) => a.w * a.h - b.w * b.h)[0] ?? null
  )
}

/** Moves tables by a delta (snapping each center), then gives each the area under its center. */
export function moveTables(
  draft: FloorDraft,
  keys: Set<string>,
  dx: number,
  dy: number,
  step: number,
  origin: FloorDraft = draft,
): FloorDraft {
  const start = new Map(origin.tables.map((t) => [t.key, t]))
  return {
    ...draft,
    tables: draft.tables.map((table) => {
      if (!keys.has(table.key)) return table
      const from = start.get(table.key) ?? table
      const moved = keepOnPlan({
        ...table,
        x: snapTo(from.x + dx, step),
        y: snapTo(from.y + dy, step),
      })
      const area = areaAt(draft.areas, moved.x, moved.y)
      return area ? { ...moved, areaId: area.id } : moved
    }),
  }
}

/** Moves an area region and the tables that belong to it. */
export function moveArea(
  draft: FloorDraft,
  id: string,
  dx: number,
  dy: number,
  step: number,
  origin: FloorDraft = draft,
): FloorDraft {
  const from = origin.areas.find((a) => a.id === id)
  if (!from) return draft
  const x = clamp(snapTo(from.x + dx, step), 0, 100 - from.w)
  const y = clamp(snapTo(from.y + dy, step), 0, 100 - from.h)
  const shiftX = x - from.x
  const shiftY = y - from.y
  const start = new Map(origin.tables.map((t) => [t.key, t]))
  return {
    ...draft,
    areas: draft.areas.map((a) => (a.id === id ? { ...a, x: round2(x), y: round2(y) } : a)),
    tables: draft.tables.map((t) => {
      const before = start.get(t.key)
      if (t.areaId !== id || !before) return t
      return keepOnPlan({ ...t, x: before.x + shiftX, y: before.y + shiftY })
    }),
  }
}

export function resizeArea(draft: FloorDraft, id: string, w: number, h: number, step: number) {
  return {
    ...draft,
    areas: draft.areas.map((a) =>
      a.id === id
        ? {
            ...a,
            w: round2(clamp(snapTo(w, step), MIN_AREA, 100 - a.x)),
            h: round2(clamp(snapTo(h, step), MIN_AREA, 100 - a.y)),
          }
        : a,
    ),
  }
}

export function resizeTable(table: DraftTable, w: number, h: number, step: number): DraftTable {
  const size = (value: number) => round2(clamp(snapTo(value, step / 2), MIN_TABLE, MAX_TABLE))
  return keepOnPlan({ ...table, w: size(w), h: size(h) })
}

/** Angle in degrees 0–359; snaps to 15° steps unless free. */
export function normalizeRotation(degrees: number, free = false) {
  const value = free ? Math.round(degrees) : Math.round(degrees / 15) * 15
  return ((value % 360) + 360) % 360
}

export function updateTables(
  draft: FloorDraft,
  keys: Set<string>,
  change: (table: DraftTable) => DraftTable,
): FloorDraft {
  return { ...draft, tables: draft.tables.map((t) => (keys.has(t.key) ? change(t) : t)) }
}

/** Removes tables that are not busy; returns the draft and the busy codes that were kept. */
export function removeTables(draft: FloorDraft, keys: Set<string>) {
  const kept: string[] = []
  const deleted = [...draft.deleted]
  const tables = draft.tables.filter((t) => {
    if (!keys.has(t.key)) return true
    if (t.busy) {
      kept.push(t.code)
      return true
    }
    if (t.id) deleted.push(t.id)
    return false
  })
  return { draft: { ...draft, tables, deleted }, kept }
}

/** Next unused code with the prefix of the area's tables (A01 → A10), or `B` + number. */
export function nextCode(draft: FloorDraft, areaId: string) {
  const used = new Set(draft.tables.map((t) => t.code.toUpperCase()))
  const sample = draft.tables.find((t) => t.areaId === areaId)?.code ?? 'B00'
  const match = /^(.*?)(\d+)$/.exec(sample)
  const prefix = match ? match[1] : `${sample}-`
  const width = match ? match[2].length : 2
  for (let n = 1; n < 1000; n++) {
    const code = `${prefix}${String(n).padStart(width, '0')}`
    if (!used.has(code.toUpperCase())) return code
  }
  return `${prefix}${Date.now() % 1000}`
}

export interface TableTemplate {
  id: string
  label: string
  seats: number
  shape: TableShape
  w: number
  h: number
}

export const TABLE_TEMPLATES: TableTemplate[] = [
  { id: 'rect-2', label: 'Bàn 2 ghế', seats: 2, shape: 'RECT', w: 3.6, h: 4.6 },
  { id: 'rect-4', label: 'Bàn 4 ghế', seats: 4, shape: 'RECT', w: 4.8, h: 4.6 },
  { id: 'rect-6', label: 'Bàn 6 ghế', seats: 6, shape: 'RECT', w: 6.4, h: 4.6 },
  { id: 'round-4', label: 'Bàn tròn 4', seats: 4, shape: 'ROUND', w: 4, h: 7 },
  { id: 'round-8', label: 'Bàn tròn 8', seats: 8, shape: 'ROUND', w: 5.4, h: 9.4 },
  { id: 'long-10', label: 'Bàn dài 10', seats: 10, shape: 'RECT', w: 10, h: 5 },
]

let newKey = 0
export const freshKey = () => `new-${Date.now().toString(36)}-${++newKey}`

export function addTable(
  draft: FloorDraft,
  template: TableTemplate,
  x: number,
  y: number,
  step: number,
) {
  const area = areaAt(draft.areas, x, y)
  if (!area) return { draft, error: 'Thả bàn vào trong một khu vực.' }
  if (draft.tables.filter((t) => t.areaId === area.id).length >= area.capacity)
    return { draft, error: `${area.name} đã đủ ${area.capacity} bàn.` }
  const table = keepOnPlan({
    key: freshKey(),
    code: nextCode(draft, area.id),
    seats: template.seats,
    areaId: area.id,
    busy: false,
    x: snapTo(x, step),
    y: snapTo(y, step),
    w: template.w,
    h: template.h,
    rotation: 0,
    shape: template.shape,
  })
  return { draft: { ...draft, tables: [...draft.tables, table] }, key: table.key, error: '' }
}

/** Copies tables beside the originals with new codes; returns the draft and the new keys. */
export function duplicateTables(draft: FloorDraft, keys: Set<string>) {
  let next = draft
  const added: string[] = []
  for (const table of draft.tables.filter((t) => keys.has(t.key))) {
    const area = next.areas.find((a) => a.id === table.areaId)
    if (area && next.tables.filter((t) => t.areaId === area.id).length >= area.capacity) continue
    const copy = keepOnPlan({
      ...table,
      key: freshKey(),
      id: undefined,
      busy: false,
      code: nextCode(next, table.areaId),
      x: table.x + 2,
      y: table.y + 2,
    })
    next = { ...next, tables: [...next.tables, copy] }
    added.push(copy.key)
  }
  return { draft: next, keys: added }
}

/** First problem that would make the server refuse the save, or ''. */
export function draftError(draft: FloorDraft) {
  const names = new Set<string>()
  for (const area of draft.areas) {
    const name = area.name.trim()
    if (!name || name.length > 100) return 'Tên khu vực từ 1 đến 100 ký tự.'
    if (names.has(name)) return `Tên khu vực bị trùng: ${name}.`
    names.add(name)
  }
  const codes = new Set<string>()
  for (const table of draft.tables) {
    const code = table.code.trim()
    if (!code || code.length > 30) return 'Mã bàn từ 1 đến 30 ký tự.'
    if (codes.has(code)) return `Mã bàn bị trùng: ${code}.`
    codes.add(code)
    if (!Number.isInteger(table.seats) || table.seats < 1 || table.seats > MAX_SEATS)
      return `Bàn ${code}: số ghế từ 1 đến ${MAX_SEATS}.`
    if (!draft.areas.some((a) => a.id === table.areaId)) return `Bàn ${code} chưa thuộc khu nào.`
  }
  for (const area of draft.areas) {
    const count = draft.tables.filter((t) => t.areaId === area.id).length
    if (count > area.capacity)
      return `${area.name.trim()} có ${count} bàn, tối đa ${area.capacity}. Chuyển bớt bàn sang khu khác.`
  }
  return ''
}

const sameTable = (a: DraftTable, b: DraftTable) =>
  a.code.trim() === b.code &&
  a.seats === b.seats &&
  a.areaId === b.areaId &&
  a.x === b.x &&
  a.y === b.y &&
  a.w === b.w &&
  a.h === b.h &&
  a.rotation === b.rotation &&
  a.shape === b.shape

const sameArea = (a: DraftArea, b: DraftArea) =>
  a.name.trim() === b.name && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h

const placement = (t: DraftTable) => ({
  areaId: t.areaId,
  code: t.code.trim(),
  seats: t.seats,
  x: t.x,
  y: t.y,
  w: t.w,
  h: t.h,
  rotation: t.rotation,
  shape: t.shape,
})

/**
 * Body of PUT /manager/floor-plan. Tables still on their legacy slot count as changed only when
 * edited, so the first save of an untouched plan sends nothing for them.
 */
export function savePayload(base: FloorDraft, draft: FloorDraft) {
  const baseTables = new Map(base.tables.map((t) => [t.key, t]))
  const baseAreas = new Map(base.areas.map((a) => [a.id, a]))
  const areas = draft.areas
    .filter((a) => {
      const before = baseAreas.get(a.id)
      return !before || !sameArea(a, before)
    })
    .map((a) => ({ id: a.id, name: a.name.trim(), x: a.x, y: a.y, w: a.w, h: a.h }))
  const tables = draft.tables
    .filter((t) => {
      const before = t.id ? baseTables.get(t.key) : undefined
      return t.id && (!before || !sameTable(t, before))
    })
    .map((t) => ({ id: t.id as string, ...placement(t) }))
  const created = draft.tables.filter((t) => !t.id).map(placement)
  return { areas, tables, created, deleted: [...draft.deleted] }
}

export const changeCount = (payload: ReturnType<typeof savePayload>) =>
  payload.areas.length + payload.tables.length + payload.created.length + payload.deleted.length

export interface History {
  past: FloorDraft[]
  present: FloorDraft
  future: FloorDraft[]
}

const HISTORY_LIMIT = 100

export const historyOf = (present: FloorDraft): History => ({ past: [], present, future: [] })

export function commit(history: History, next: FloorDraft): History {
  if (next === history.present) return history
  return {
    past: [...history.past, history.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
  }
}

export function undo(history: History): History {
  const previous = history.past.at(-1)
  if (!previous) return history
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future],
  }
}

export function redo(history: History): History {
  const [next, ...future] = history.future
  if (!next) return history
  return { past: [...history.past, history.present], present: next, future }
}

/** Adds areas created or removed while editing, without touching the tables being edited. */
export function mergeAreas(draft: FloorDraft, fresh: FloorDraft): FloorDraft {
  const freshIds = new Set(fresh.areas.map((a) => a.id))
  const known = new Set(draft.areas.map((a) => a.id))
  const areas = [
    ...draft.areas.filter((a) => freshIds.has(a.id)),
    ...fresh.areas.filter((a) => !known.has(a.id)),
  ]
  return areas.length === draft.areas.length && areas.every((a, i) => a === draft.areas[i])
    ? draft
    : { ...draft, areas }
}
