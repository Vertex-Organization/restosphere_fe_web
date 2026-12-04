import { matchesSearch } from '../../api/manager/labels'
import type { Area, RestaurantTable } from '../../api/manager/types'

const zones = ['A', 'B', 'H'] as const
type PlanZone = (typeof zones)[number]

export interface FloorGroup {
  area: Area | null
  tables: RestaurantTable[]
  visible: RestaurantTable[]
}

interface Slot {
  column: number
  row: number
  round?: boolean
}

const referenceSlots: Record<PlanZone, Slot[]> = {
  A: [1, 2, 3].flatMap((row) => [1, 5, 9].map((column) => ({ column, row }))),
  B: [1, 2].flatMap((row) => [1, 5, 9].map((column) => ({ column, row }))),
  H: [
    ...[1, 2].flatMap((row) => [1, 5, 9].map((column) => ({ column, row }))),
    { column: 3, row: 3, round: true },
    { column: 7, row: 3, round: true },
  ],
}

export function placeFloorGroups(groups: FloorGroup[]) {
  const planned = new Map<PlanZone, FloorGroup>()
  const remaining: FloorGroup[] = []
  for (const group of groups) {
    const prefix = /^(?:khu\s+)?([ABH])(?=$|[\s.·:–—-])/i.exec(group.area?.name.trim() ?? '')?.[1]
    const zone = zones.find((letter) => letter === prefix?.toUpperCase())
    if (zone && !planned.has(zone)) planned.set(zone, group)
    else remaining.push(group)
  }
  const outsidePlan = remaining.filter((group) => {
    const { area } = group
    if (!area) return true
    const outside = ['ngoai troi', 'san hien', 'san vuon'].some((label) =>
      matchesSearch(label, area.name),
    )
    const order = outside ? zones : (['H', 'A', 'B'] as const)
    const free = order.find((zone) => !planned.has(zone))
    if (!free) return true
    planned.set(free, group)
    return false
  })
  return { planned, outsidePlan }
}

export function makeFloorPlan(zone: PlanZone, tables: RestaurantTable[]) {
  const slots = referenceSlots[zone]
  const assigned = new Map<number, RestaurantTable>()
  const waiting = tables.filter((table) => {
    const code = /^([ABH])0*(\d+)$/i.exec(table.code.trim())
    if (!code || code[1].toUpperCase() !== zone) return true
    const index = Number(code[2]) - 1
    if (!slots[index] || assigned.has(index)) return true
    assigned.set(index, table)
    return false
  })
  const furniture = slots.flatMap((slot, index) => {
    const table = assigned.get(index) ?? waiting.shift()
    return table ? [{ table, ...slot }] : []
  })
  return { furniture, outsidePlan: waiting }
}
