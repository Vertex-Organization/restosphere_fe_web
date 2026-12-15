import { inStation, type StationId } from './stations'
import type { KitchenData } from './types'

/** How long the "new dishes" notice stays on the kitchen board. */
export const NEW_DISH_POPUP_MS = 2000
/** Photos stacked in the notice; further dishes show as a "+N" bubble. */
export const NEW_DISH_PHOTO_LIMIT = 4

export interface NewDishPopup {
  menuItemId: string
  name: string
  quantity: number
  imageUrl?: string
  categoryId?: string
}

type PopupData = Pick<KitchenData, 'items' | 'menuItems' | 'menuCategories'>

/** Dishes that reached the kitchen since `previous`, one entry per menu item with
 * quantities added up. Returns nothing on the first load, when `previous` is null. */
export function collectNewDishPopups(
  previous: ReadonlySet<string> | null,
  data: PopupData,
  station: StationId,
): NewDishPopup[] {
  if (!previous) return []
  const arrived = data.items
    .filter(
      (item) =>
        item.status === 'SUBMITTED' &&
        !previous.has(item.id) &&
        inStation(data, item.menuItemId, station),
    )
    .map((item) => {
      const menu = data.menuItems.find((entry) => entry.id === item.menuItemId)
      return {
        menuItemId: item.menuItemId,
        name: menu?.name ?? item.name,
        quantity: item.quantity,
        imageUrl: menu?.imageUrl,
        categoryId: menu?.categoryId,
      }
    })
  return mergeDishPopups([], arrived)
}

/** Adds `arrived` to the dishes already in the notice; the newest dish goes first. */
export function mergeDishPopups(
  current: readonly NewDishPopup[],
  arrived: readonly NewDishPopup[],
): NewDishPopup[] {
  let merged = [...current]
  for (const dish of arrived) {
    const existing = merged.find((entry) => entry.menuItemId === dish.menuItemId)
    const quantity = dish.quantity + (existing?.quantity ?? 0)
    merged = [
      { ...dish, quantity },
      ...merged.filter((entry) => entry.menuItemId !== dish.menuItemId),
    ]
  }
  return merged
}

/** What the single notice shows: stacked photos, a "+N" for the rest, the total count. */
export function summarizeDishPopups(dishes: readonly NewDishPopup[], limit = NEW_DISH_PHOTO_LIMIT) {
  const extra = dishes.length > limit ? dishes.length - (limit - 1) : 0
  return {
    photos: dishes.slice(0, extra ? limit - 1 : limit),
    extra,
    total: dishes.reduce((sum, dish) => sum + dish.quantity, 0),
  }
}
