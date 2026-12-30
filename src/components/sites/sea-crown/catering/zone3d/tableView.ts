/** A table standing in the zone, in metres on the zone's floor. */
export type TableSpot = {
  /** The table's code on the manager's plan; missing when only the table count is known. */
  code?: string
  seats: number
  x: number
  z: number
  /** Size of the table top, and its turn around the vertical axis in radians. */
  w: number
  d: number
  turn: number
}

type Area = { x1: number; x2: number; z1: number; z2: number }
type Point = [number, number, number]

const EYE_HEIGHT = 1.8
const TABLE_HEIGHT = 0.75
// How far the eye stands from the edge of the table.
const STEP_BACK = 2.1
const DIRECTIONS = 16

/**
 * Where to stand to look at one table: a few steps away, on the side the guest is already looking
 * from, or the nearest side that is inside `area` and from which `sees` the table.
 */
export function tableView(
  table: TableSpot,
  from: { x: number; z: number },
  area: Area,
  sees: (eye: Point, target: Point) => boolean,
): { eye: Point; target: Point } {
  const target: Point = [table.x, TABLE_HEIGHT, table.z]
  const away = Math.max(table.w, table.d) / 2 + STEP_BACK
  const start = Math.atan2(from.z - table.z, from.x - table.x)
  const eyeAt = (angle: number): Point => [
    table.x + Math.cos(angle) * away,
    EYE_HEIGHT,
    table.z + Math.sin(angle) * away,
  ]
  const inside = ([x, , z]: Point) => x >= area.x1 && x <= area.x2 && z >= area.z1 && z <= area.z2
  // 0, +1, -1, +2, -2 ... steps around the table from the guest's side.
  const eyes = Array.from({ length: DIRECTIONS }, (_, i) =>
    eyeAt(start + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * ((2 * Math.PI) / DIRECTIONS)),
  )
  const standing = eyes.filter(inside)
  const eye = standing.find((e) => sees(e, target)) ?? standing[0]
  if (eye) return { eye, target }
  const [x, y, z] = eyes[0]
  return {
    eye: [Math.min(Math.max(x, area.x1), area.x2), y, Math.min(Math.max(z, area.z1), area.z2)],
    target,
  }
}
