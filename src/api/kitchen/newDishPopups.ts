import { inStation, type StationId } from './stations'
import type { KitchenData } from './types'

/** How long the "new dishes" notice stays on the kitchen board. */
export const NEW_DISH_POPUP_MS = 2000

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

/** Total portions across the dishes in the notice. */
export function totalPortions(dishes: readonly NewDishPopup[]) {
  return dishes.reduce((sum, dish) => sum + dish.quantity, 0)
}

/** Every dish gets a card. The cards drop in and leave one after another, and the
 * steps shrink as the list grows so the whole column still fits in NEW_DISH_POPUP_MS.
 * Past COMPACT_FROM dishes the cards get smaller so the column stays on screen. */
export const COMPACT_FROM = 6

export function cardTiming(index: number, count: number) {
  return {
    dropDelay: Math.round(index * Math.min(90, 500 / count)),
    leaveDelay: Math.round(1500 + index * Math.min(60, 260 / count)),
  }
}
