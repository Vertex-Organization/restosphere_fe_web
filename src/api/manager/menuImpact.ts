import { authenticatedRequest } from '../auth'
import type { MenuItem } from './types'

const STOPPING: MenuItem['status'][] = ['SOLD_OUT', 'DISCONTINUED']

export function preorderWarning(count: number, status: MenuItem['status']) {
  const label = status === 'SOLD_OUT' ? 'hết hàng' : 'ngừng bán'
  return `Món này có trong ${count} đơn đặt trước đã xác nhận sắp tới. Chuyển sang ${label} thì các đơn đó vẫn được làm, trừ khi bếp từ chối. Tiếp tục?`
}

export async function confirmPreorderImpact(
  id: string,
  from: MenuItem['status'] | undefined,
  to: MenuItem['status'],
  ask: (message: string) => boolean = (message) => window.confirm(message),
) {
  if (!id || from === to || !STOPPING.includes(to)) return true
  const { reservations } = await authenticatedRequest<{ reservations: number }>(
    `menu/items/${encodeURIComponent(id)}/preorder-impact`,
  )
  return reservations === 0 || ask(preorderWarning(reservations, to))
}
