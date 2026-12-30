import type { ReservationSettings } from '../../../../api/reservations/service'
import { draftFrom, type TablePlan } from '../../../manager/floorLayout'
import type { Language } from '../siteData'

/** The floor plan image (1657 × 949 px) at 50 px per metre. */
export const PLAN_SIZE = { w: 33.14, d: 18.98 }

/** Where each zone's floor starts on the plan, in metres from the image's top-left corner. */
export const ZONE_CORNER: Record<ZoneKind, [number, number]> = {
  gardenA: [1.2, 1.4],
  gardenB: [1.2, 9.2],
  hall: [9.2, 5.8],
}

/** What the 3D view needs to know about a zone's tables. */
export type PlacedTable = TablePlan & { code: string; seats: number }
export type ZoneTables = { tables?: number; capacity?: number; placed?: PlacedTable[] }

/**
 * Where the zone's tables stand, computed exactly as the manager's floor plan does: a saved
 * placement as is, otherwise the legacy zone slot or the next free spot in the zone's region.
 * Out-of-service tables keep their spot on the plan but are not drawn.
 */
export function placedTables(areaId: string, areas: ReservationSettings['areas']): PlacedTable[] {
  const id = (area: string, code: string) => `${area}:${code}`
  const draft = draftFrom(
    areas.map((a) => ({
      id: a.id,
      name: a.name,
      active: true,
      sortOrder: a.sortOrder ?? 0,
      floorZone: a.floorZone ?? null,
      plan: a.plan ?? null,
    })),
    areas.flatMap((a) =>
      (a.layout ?? []).map((t) => ({
        id: id(a.id, t.code),
        code: t.code,
        areaId: a.id,
        seats: t.seats,
        status: t.outOfService ? 'OUT_OF_SERVICE' : 'AVAILABLE',
        floorSlot: t.floorSlot ?? null,
        plan: t.plan ?? null,
      })),
    ),
  )
  const hidden = new Set(
    areas.flatMap((a) =>
      (a.layout ?? []).filter((t) => t.outOfService).map((t) => id(a.id, t.code)),
    ),
  )
  return draft.tables
    .filter((t) => t.areaId === areaId && !hidden.has(t.key))
    .map(({ code, seats, x, y, w, h, rotation, shape }) => ({
      code,
      seats,
      x,
      y,
      w,
      h,
      rotation,
      shape,
    }))
}

/**
 * The three seating zones as drawn on the restaurant floor plan: two outdoor gardens on the left
 * (A above, B below) and the indoor hall on the right (C). A zone is recognised by its name, so a
 * zone the manager renames keeps its view as long as the letter or the word stays.
 */
export type ZoneKind = 'gardenA' | 'gardenB' | 'hall'

export function zoneKindOf(name: string): ZoneKind | null {
  const n = name.toLowerCase()
  if (/khu\s*a\b|zone\s*a\b/.test(n)) return 'gardenA'
  if (/khu\s*b\b|zone\s*b\b/.test(n)) return 'gardenB'
  if (/khu\s*c\b|zone\s*c\b|sảnh|hall|trong nhà|indoor/.test(n)) return 'hall'
  return null
}

/** A camera spot: where the eye is and what it looks at, in metres on the floor plan. */
export type ZoneAngle = {
  label: Record<Language, string>
  eye: [number, number, number]
  target: [number, number, number]
  /** The same view framed for a picture taller than wide (a phone held upright). */
  upright?: { eye: [number, number, number]; target: [number, number, number] }
}

/** Floor plan of one zone, in metres: x to the right, z downwards on the plan, y up. */
export type ZonePlan = {
  outdoor: boolean
  /** The zone's floor. */
  floor: { x: number; z: number; w: number; d: number }
  /**
   * Where table centres may stand, clear of planters and walls with room for the chairs. A garden
   * table the plan puts outside it is moved to its edge; the hall uses the plan's spots as they are.
   */
  seating: { x: number; z: number; w: number; d: number }
  description: Record<Language, string>
  angles: ZoneAngle[]
}

// 1 m = 50 px of the floor plan image (1657 × 949 px), so the whole plan is about 33 × 19 m.
// The two gardens are drawn 1.45× larger than the plan (and the plot around them with them), so
// real-size tables and chairs have room to breathe.
export const GARDEN_SCALE = 1.45
export const ZONE_PLANS: Record<ZoneKind, ZonePlan> = {
  gardenA: {
    outdoor: true,
    floor: { x: 0, z: 0, w: 13.92, d: 9.86 },
    seating: { x: 2.4, z: 2.4, w: 8.6, d: 5 },
    description: {
      vi: 'Sân vườn phía trên, viền cây xanh và đèn sân vườn, cửa kính đôi thông vào sảnh chính.',
      en: 'Upper garden lined with greenery and garden lights, with glass doors into the main hall.',
    },
    angles: [
      {
        label: { vi: 'Toàn cảnh', en: 'Overview' },
        eye: [6.67, 7.83, 16.24],
        target: [6.96, 0.43, 4.64],
        upright: { eye: [6.96, 9.4, 11.8], target: [6.96, 0, 4.9] },
      },
      {
        label: { vi: 'Từ cửa sảnh', en: 'From the hall door' },
        eye: [13.34, 1.65, 2.03],
        target: [3.62, 1.16, 6.09],
      },
      {
        label: { vi: 'Ngồi tại bàn', en: 'At a table' },
        eye: [1.4, 1.35, 8.9],
        target: [9.86, 1.3, 2.32],
      },
      {
        label: { vi: 'Nhìn từ trên', en: 'From above' },
        eye: [6.96, 18.85, 5.0],
        target: [6.96, 0.0, 4.93],
        upright: { eye: [6.96, 15, 5.0], target: [6.96, 0, 4.93] },
      },
    ],
  },
  gardenB: {
    outdoor: true,
    floor: { x: 0, z: 0, w: 11.46, d: 10.73 },
    seating: { x: 2.4, z: 2.8, w: 6.4, d: 5.2 },
    description: {
      vi: 'Sân vườn phía dưới, lối bậc đá dẫn vào, bồn cây và đèn lồng sân vườn quanh khu, cửa hông vào sảnh.',
      en: 'Lower garden reached by stepping stones, ringed by planters and garden lanterns, side door to the hall.',
    },
    angles: [
      {
        label: { vi: 'Toàn cảnh', en: 'Overview' },
        eye: [5.22, 7.54, 16.82],
        target: [5.65, 0.43, 5.22],
        upright: { eye: [6, 9.2, 12.2], target: [6, 0, 5.4] },
      },
      {
        label: { vi: 'Từ lối bậc đá', en: 'From the stepping stones' },
        eye: [6.67, 1.65, 0.43],
        target: [5.22, 1.01, 9.28],
      },
      {
        label: { vi: 'Ngồi tại bàn', en: 'At a table' },
        eye: [10.6, 1.35, 9.9],
        target: [2.32, 1.3, 2.9],
      },
      {
        label: { vi: 'Nhìn từ trên', en: 'From above' },
        eye: [5.73, 18.85, 5.44],
        target: [5.73, 0.0, 5.37],
        upright: { eye: [5.73, 13, 5.44], target: [5.73, 0, 5.37] },
      },
    ],
  },
  hall: {
    outdoor: false,
    floor: { x: 0, z: 0, w: 23, d: 10.6 },
    seating: { x: 1.6, z: 1.4, w: 15.6, d: 6.6 },
    description: {
      vi: 'Sảnh lớn trong nhà, mặt kính hai phía, quầy lễ tân cạnh cửa chính, quầy pass bếp phía trong.',
      en: 'Large indoor hall with glass on two sides, reception by the main door, kitchen pass at the back.',
    },
    angles: [
      {
        label: { vi: 'Toàn cảnh', en: 'Overview' },
        eye: [-0.4, 5.4, 12.6],
        target: [10.5, 0.5, 4.6],
        upright: { eye: [25.5, 13, 5.3], target: [13, 0, 5.3] },
      },
      {
        label: { vi: 'Từ cửa chính', en: 'From the main door' },
        eye: [10.4, 1.65, 10.2],
        target: [9.6, 1, 0],
      },
      {
        label: { vi: 'Phía cửa kính', en: 'By the windows' },
        eye: [3, 1.4, 1.2],
        target: [21, 1, 9],
      },
      {
        label: { vi: 'Hành lang ra sân A', en: 'Corridor to garden A' },
        eye: [3.3, 1.6, -4.3],
        target: [4.6, 1.1, 4.5],
      },
      {
        label: { vi: 'Nhìn từ trên', en: 'From above' },
        eye: [11.5, 22, 5.35],
        target: [11.5, 0, 5.3],
        upright: { eye: [11.43, 17.5, 5.3], target: [11.5, 0, 5.3] },
      },
    ],
  },
}

/** Seats per table: the zone's real seat count spread over its real table count. */
export function seatsPerTable(tables: number, capacity: number) {
  const n = Math.max(1, tables)
  const base = Math.floor(capacity / n)
  return Array.from({ length: n }, (_, i) => Math.max(2, base + (i < capacity % n ? 1 : 0)))
}
