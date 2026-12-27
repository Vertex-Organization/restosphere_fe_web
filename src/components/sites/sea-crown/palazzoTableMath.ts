export const PALAZZO_COURSE_COUNT = 8
export const PALAZZO_STEP = 360 / PALAZZO_COURSE_COUNT

export type PalazzoTableMetrics = {
  stageSize: number
  orbitRadius: number
  plateSize: number
  centerX: number
  centerY: number
  /** Where the served plate sits on the table, in degrees (90 = straight down). */
  frontAngle: number
  /** Top of the dish copy, just below the table. */
  copyTop: number
  compact: boolean
}

export function normalizeAngle(angle: number) {
  return ((((angle + 180) % 360) + 360) % 360) - 180
}

export function getActiveCourse(angle: number, count = PALAZZO_COURSE_COUNT) {
  const step = 360 / count
  return ((Math.round(-angle / step) % count) + count) % count
}

type PlateGeometry = Pick<PalazzoTableMetrics, 'centerY' | 'orbitRadius' | 'plateSize'>

/** Top edge of a plate, in section pixels, when it sits `offset` degrees from the front. */
export function getPlateTop(offset: number, m: PlateGeometry) {
  return m.centerY + m.orbitRadius * Math.cos((offset * Math.PI) / 180) - m.plateSize / 2
}

/**
 * A plate stays fully visible while it slides round the table and only fades
 * out as it reaches the top edge of the section: from its top edge at
 * `+0.15 × plate` (opaque) to `-0.35 × plate` (gone).
 */
export function getPlateOpacity(offset: number, m: PlateGeometry) {
  if (Math.abs(offset) >= 175) return 0
  const top = getPlateTop(offset, m)
  return Math.max(0, Math.min(1, (top + 0.35 * m.plateSize) / (0.5 * m.plateSize)))
}

/**
 * Degrees between neighbouring plates on screen. Wide enough that, once the
 * table settles, the neighbours are already past the top edge, so only the
 * served plate shows.
 */
export function getPlateSpacing(m: PlateGeometry) {
  const limit = (-0.35 * m.plateSize + m.plateSize / 2 - m.centerY) / m.orbitRadius
  const angle = (Math.acos(Math.max(-1, Math.min(1, limit))) * 180) / Math.PI
  return Math.max(60, Math.min(150, angle + 6))
}

/**
 * The table hangs from the top of the section, centred, with only its lower
 * half in view. One plate is served at the front (bottom) of the table and
 * the dish copy sits underneath it.
 */
export function getPalazzoTableMetrics(width: number, height: number): PalazzoTableMetrics {
  const compact = width < 1000
  const stageSize = compact
    ? Math.min(1.3 * width, 0.75 * height)
    : Math.min(0.6 * width, 1.05 * height, 1000)
  const tableBottom = (compact ? 0.38 : 0.4) * height
  const plateSize = compact
    ? Math.min(0.55 * width, 0.42 * stageSize, 0.3 * height)
    : Math.min(0.3 * height, 0.38 * stageSize, 300)
  const centerY = tableBottom - stageSize / 2

  return {
    stageSize,
    orbitRadius: stageSize / 2 - 0.36 * plateSize,
    plateSize,
    centerX: width / 2,
    centerY,
    frontAngle: 90,
    copyTop: tableBottom + 0.2 * plateSize + (compact ? 20 : 28),
    compact,
  }
}
