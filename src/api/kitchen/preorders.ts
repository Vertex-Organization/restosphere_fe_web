import type { BadgeTone } from '../../components/kitchen/KitchenStatusBadge'
import {
  minutesBetween,
  READY_LATE_MINUTES,
  READY_WARN_MINUTES,
  waitTone,
  type TimeTone,
} from './selectors'
import type { KitchenPreorder, KitchenPreorderItem, PreorderItemStatus } from './types'

export interface PreorderView extends KitchenPreorder {
  minutesToCook: number
}

export type PreorderPhase = 'new' | 'preparing' | 'ready'

export interface PreorderDishView {
  item: KitchenPreorderItem
  booking: KitchenPreorder
  phase: PreorderPhase
  minutes: number
  tone: TimeTone
}

export type MergedRow<O> = { kind: 'order'; dish: O } | { kind: 'preorder'; dish: PreorderDishView }

const cookAt = (booking: KitchenPreorder) => new Date(booking.cookFrom).getTime()

export function isUpcomingPreorderItem(
  booking: KitchenPreorder,
  item: KitchenPreorderItem,
  now: number,
) {
  return item.status === 'WAITING' && cookAt(booking) > now
}

export function buildPreorderBoard(
  bookings: readonly KitchenPreorder[],
  now: number,
): PreorderView[] {
  return bookings
    .flatMap((booking) => {
      const items = booking.items.filter((item) => isUpcomingPreorderItem(booking, item, now))
      if (!items.length) return []
      return [{ ...booking, items, minutesToCook: Math.ceil((cookAt(booking) - now) / 60000) }]
    })
    .sort((a, b) => a.cookFrom.localeCompare(b.cookFrom) || a.code.localeCompare(b.code))
}

const PHASE_BY_STATUS: Partial<Record<PreorderItemStatus, PreorderPhase>> = {
  WAITING: 'new',
  PREPARING: 'preparing',
  READY: 'ready',
}

export function buildPreorderDishes(
  bookings: readonly KitchenPreorder[],
  now: number,
): PreorderDishView[] {
  return bookings.flatMap((booking) =>
    booking.items.flatMap((item) => {
      const phase = PHASE_BY_STATUS[item.status]
      if (!phase || isUpcomingPreorderItem(booking, item, now)) return []
      const since =
        phase === 'ready' ? item.readyAt : phase === 'preparing' ? item.startedAt : undefined
      const minutes = minutesBetween(since ?? booking.cookFrom, now)
      const tone =
        phase === 'ready'
          ? waitTone(minutes, READY_WARN_MINUTES, READY_LATE_MINUTES)
          : waitTone(minutes)
      return [{ item, booking, phase, minutes, tone } satisfies PreorderDishView]
    }),
  )
}

export function preorderDishAt(dish: PreorderDishView) {
  return (dish.phase === 'ready' ? dish.item.readyAt : undefined) ?? dish.booking.cookFrom
}

export function mergeDishRows<O extends { item: { id: string } }>(
  orders: readonly O[],
  preorders: readonly PreorderDishView[],
  orderAt: (dish: O) => string,
  first: (dish: O) => boolean = () => false,
): MergedRow<O>[] {
  const pinned = orders.filter(first)
  const rest = orders.filter((dish) => !first(dish))
  const later = [...preorders].sort(
    (a, b) =>
      preorderDishAt(a).localeCompare(preorderDishAt(b)) || a.item.id.localeCompare(b.item.id),
  )
  const rows: MergedRow<O>[] = pinned.map((dish) => ({ kind: 'order', dish }))
  let i = 0
  let j = 0
  while (i < rest.length || j < later.length) {
    const takeOrder =
      j >= later.length || (i < rest.length && orderAt(rest[i]) <= preorderDishAt(later[j]))
    if (takeOrder) rows.push({ kind: 'order', dish: rest[i++] })
    else rows.push({ kind: 'preorder', dish: later[j++] })
  }
  return rows
}

const BADGES: Record<PreorderItemStatus, { label: string; tone: BadgeTone }> = {
  WAITING: { label: 'Chờ làm', tone: 'info' },
  PREPARING: { label: 'Đang chế biến', tone: 'warning' },
  READY: { label: 'Đã xong', tone: 'success' },
  REJECTED: { label: 'Bếp từ chối', tone: 'danger' },
  CANCELLED: { label: 'Đã hủy', tone: 'danger' },
}

export function preorderBadge(status: PreorderItemStatus) {
  return BADGES[status]
}
