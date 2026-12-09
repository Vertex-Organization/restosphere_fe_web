import type { Area, RestaurantTable } from '../../api/manager/types'

const zones = ['A', 'B', 'H'] as const
type PlanZone = (typeof zones)[number]

export interface FloorGroup {
  area: Area | null
  tables: RestaurantTable[]
  visible: RestaurantTable[]
}

export const referenceSlots = {
  A: [1, 2].flatMap((row) => [1, 7].map((column) => ({ column, row }))),
  B: [1, 2].flatMap((row) => [1, 7].map((column) => ({ column, row }))),
  H: [1, 2, 3].flatMap((row) => [1, 4, 7, 10].map((column) => ({ column, row }))),
}

export function placeFloorGroups(groups: FloorGroup[]) {
  const planned = new Map<PlanZone, FloorGroup>()
  const outsidePlan: FloorGroup[] = []
  for (const group of groups) {
    const zone = zones[(group.area?.floorZone ?? 0) - 1]
    if (zone && !planned.has(zone)) planned.set(zone, group)
    else outsidePlan.push(group)
  }
  return { planned, outsidePlan }
}

export function makeFloorPlan(zone: PlanZone, tables: RestaurantTable[]) {
  const slots = referenceSlots[zone]
  const assigned = new Set<number>()
  const outsidePlan: RestaurantTable[] = []
  const furniture = tables.flatMap((table) => {
    const index = table.floorSlot
    if (index == null || !slots[index] || assigned.has(index)) {
      outsidePlan.push(table)
      return []
    }
    assigned.add(index)
    return [{ table, ...slots[index], round: false }]
  })
  return { furniture, outsidePlan }
}
