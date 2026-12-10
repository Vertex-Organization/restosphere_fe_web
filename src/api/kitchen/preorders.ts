import type { BadgeTone } from '../../components/kitchen/KitchenStatusBadge'
import type { KitchenPreorder, PreorderItemStatus } from './types'

export type PreorderCounts = Partial<Record<'WAITING' | 'PREPARING' | 'READY', number>>

export interface PreorderView extends KitchenPreorder {
  /** Minutes until the cook time; negative once it has passed. */
  minutesToCook: number
  /** The cook time has come: the kitchen should be working on it. */
  due: boolean
  /** The guest time has passed and some dish is still not ready. */
  overdue: boolean
  counts: PreorderCounts
  /** Every dish still wanted is ready. */
  allReady: boolean
}

const LIVE: PreorderItemStatus[] = ['WAITING', 'PREPARING', 'READY']

/** Bookings that still have a dish to cook or hand over, soonest cook time first. */
export function buildPreorderBoard(bookings: readonly KitchenPreorder[], now: number) {
  return bookings
    .flatMap((booking) => {
      const live = booking.items.filter((item) => LIVE.includes(item.status))
      if (!live.length) return []
      const counts: PreorderCounts = {}
      for (const item of live) {
        const key = item.status as keyof PreorderCounts
        counts[key] = (counts[key] ?? 0) + 1
      }
      const cookAt = new Date(booking.cookFrom).getTime()
      const allReady = live.every((item) => item.status === 'READY')
      return [
        {
          ...booking,
          minutesToCook: Math.ceil((cookAt - now) / 60000),
          due: cookAt <= now,
          overdue: new Date(booking.startsAt).getTime() <= now && !allReady,
          counts,
          allReady,
        } satisfies PreorderView,
      ]
    })
    .sort(
      (a, b) => a.cookFrom.localeCompare(b.cookFrom) || a.code.localeCompare(b.code),
    )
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
