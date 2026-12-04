import { matchesSearch } from '../../api/manager/labels'
import type { Area, RestaurantTable, TableStatus } from '../../api/manager/types'

const tableCodeOrder = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })

export interface TableWorkspaceState {
  view: 'plan' | 'list'
  query: string
  status: string
  areaId: string
}

export const initialTableWorkspace: TableWorkspaceState = {
  view: 'plan',
  query: '',
  status: '',
  areaId: '',
}

export const TABLE_STATUSES = [
  'AVAILABLE',
  'OCCUPIED',
  'CLEANING',
  'OUT_OF_SERVICE',
] as const satisfies readonly TableStatus[]

export function groupWorkspaceTables(
  areas: Area[],
  tables: RestaurantTable[],
  { areaId, status, query }: Pick<TableWorkspaceState, 'areaId' | 'status' | 'query'>,
) {
  const groups = [...areas]
    .sort(
      (left, right) =>
        left.sortOrder - right.sortOrder || tableCodeOrder.compare(left.name, right.name),
    )
    .map((area) => ({ area, tables: [] as RestaurantTable[] }))
  const byId = new Map(groups.map((group) => [group.area.id, group.tables]))
  const unassigned: RestaurantTable[] = []
  for (const table of [...tables].sort((left, right) =>
    tableCodeOrder.compare(left.code, right.code),
  )) {
    const assigned = byId.get(table.areaId) ?? unassigned
    assigned.push(table)
  }

  return [...groups, ...(unassigned.length ? [{ area: null, tables: unassigned }] : [])].map(
    (group) => ({
      ...group,
      visible:
        areaId && group.area?.id !== areaId
          ? []
          : group.tables.filter(
              (table) => (!status || table.status === status) && matchesSearch(query, table.code),
            ),
    }),
  )
}
