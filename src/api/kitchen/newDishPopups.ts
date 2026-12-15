import { inStation, type StationId } from './stations'
import type { KitchenData } from './types'

/** How long one "new dish" popup stays on the kitchen board. */
export const NEW_DISH_POPUP_MS = 2000
/** Popups shown at once; the rest collapse into a "+N" line so the board stays visible. */
export const NEW_DISH_POPUP_LIMIT = 3

export interface NewDishPopup {
  /** Stable across polls: the ids of the order items it stands for. */
  key: string
  menuItemId: string
  name: string
  quantity: number
  tables: string[]
  imageUrl?: string
  categoryId?: string
}

type PopupData = Pick<KitchenData, 'items' | 'orders' | 'menuItems' | 'menuCategories'>

/** Dishes that reached the kitchen since `previous`, one popup per menu item with
 * quantities added up. Returns nothing on the first load, when `previous` is null. */
export function collectNewDishPopups(
  previous: ReadonlySet<string> | null,
  data: PopupData,
  station: StationId,
): NewDishPopup[] {
  if (!previous) return []
  const groups = new Map<string, { ids: string[]; popup: NewDishPopup }>()
  for (const item of data.items) {
    if (item.status !== 'SUBMITTED' || previous.has(item.id)) continue
    if (!inStation(data, item.menuItemId, station)) continue
    const table = data.orders.find((order) => order.id === item.orderId)?.tableCode
    const group = groups.get(item.menuItemId)
    if (group) {
      group.ids.push(item.id)
      group.popup.quantity += item.quantity
      if (table && !group.popup.tables.includes(table)) group.popup.tables.push(table)
      continue
    }
    const menu = data.menuItems.find((entry) => entry.id === item.menuItemId)
    groups.set(item.menuItemId, {
      ids: [item.id],
      popup: {
        key: '',
        menuItemId: item.menuItemId,
        name: menu?.name ?? item.name,
        quantity: item.quantity,
        tables: table ? [table] : [],
        imageUrl: menu?.imageUrl,
        categoryId: menu?.categoryId,
      },
    })
  }
  return [...groups.values()].map(({ ids, popup }) => ({ ...popup, key: ids.sort().join('+') }))
}

/** Newest first, at most `limit` cards; `hidden` counts the dishes left out. */
export function visibleDishPopups<T extends { quantity: number }>(
  popups: readonly T[],
  limit = NEW_DISH_POPUP_LIMIT,
) {
  const newestFirst = [...popups].reverse()
  const hidden = newestFirst.slice(limit)
  return {
    shown: newestFirst.slice(0, limit),
    hidden: hidden.length,
    hiddenQuantity: hidden.reduce((sum, popup) => sum + popup.quantity, 0),
  }
}

export function tablesLabel(tables: readonly string[]) {
  if (!tables.length) return ''
  if (tables.length <= 2) return `Bàn ${tables.join(', ')}`
  return `${tables.length} bàn`
}
