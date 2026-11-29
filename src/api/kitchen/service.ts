import { authenticatedRequest } from '../auth'
import { ApiError } from '../client'
import { describeRejection } from './labels'
import { itemActionSummary } from './rules'
import { KitchenError } from './types'
import type {
  CommandResult,
  KitchenCommand,
  KitchenData,
  KitchenNotification,
  KitchenOrder,
  KitchenOrderItem,
  MenuAvailability,
  MenuItem,
  NotificationKind,
  StaffMember,
} from './types'

export interface KitchenService {
  /** Current kitchen state. Called on start and by polling. */
  load(): Promise<KitchenData>
  /** Applies one command; rejects with KitchenError (CONFLICT when the item changed meanwhile). */
  execute(actor: StaffMember, command: KitchenCommand): Promise<CommandResult>
  /** Notifies when data changed elsewhere (another tab, push channel…). */
  subscribe(listener: () => void): () => void
}

type KitchenOrderDto = KitchenOrder & { items?: KitchenOrderItem[] }

const STATUS_CODES: Record<number, 'FORBIDDEN' | 'CONFLICT' | 'INVALID' | 'NOT_FOUND'> = {
  403: 'FORBIDDEN',
  409: 'CONFLICT',
  400: 'INVALID',
  404: 'NOT_FOUND',
}

/** Maps HTTP failures to KitchenError; other errors (e.g. 401, 5xx) pass through unchanged. */
async function call<T>(request: Promise<T>): Promise<T> {
  try {
    return await request
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0) throw new KitchenError('NETWORK', error.message)
      const code = STATUS_CODES[error.status]
      if (code) {
        const rejected = error.status === 400 || error.status === 409
        throw new KitchenError(
          code,
          rejected ? describeRejection(error.detail, error.message) : error.message,
        )
      }
    }
    throw error
  }
}

const send = <T>(method: 'POST' | 'PATCH', path: string, body: unknown) =>
  call(authenticatedRequest<T>(path, { method, body: JSON.stringify(body) }))
const post = <T>(path: string, body: unknown) => send<T>('POST', path, body)
const patch = <T>(path: string, body: unknown) => send<T>('PATCH', path, body)

// --- Backend DTOs (Kitchen*Response.java) -> types.ts -----------------------
// The backend serialises absent values as null and has a few wider enums.

interface MenuItemDto {
  id: string
  name: string
  categoryId: string
  imageUrl?: string | null
  status: MenuAvailability
  updatedAt: string
}
interface NotificationDto {
  id: string
  kind: string
  title: string
  body: string
  at: string
  orderId?: string | null
  readBy?: string[] | null
}

const MENU_AVAILABILITY: MenuAvailability[] = ['AVAILABLE', 'SOLD_OUT', 'DISCONTINUED']

const orUndefined = <T>(value: T | null | undefined): T | undefined => value ?? undefined

function toMenuItem(dto: MenuItemDto): MenuItem {
  return {
    id: dto.id,
    name: dto.name,
    categoryId: dto.categoryId,
    ...(dto.imageUrl ? { imageUrl: dto.imageUrl } : {}),
    status: MENU_AVAILABILITY.includes(dto.status) ? dto.status : 'AVAILABLE',
    updatedAt: dto.updatedAt,
  }
}

function toNotification(dto: NotificationDto): KitchenNotification {
  return {
    id: dto.id,
    kind: dto.kind as NotificationKind,
    title: dto.title,
    body: dto.body,
    at: dto.at,
    ...(orUndefined(dto.orderId) ? { orderId: dto.orderId as string } : {}),
    readBy: dto.readBy ?? [],
  }
}

async function load(): Promise<KitchenData> {
  const [snapshot, dtos, menuItems, notifications] = await Promise.all([
    call(authenticatedRequest<KitchenData>('workspaces/kitchen')),
    call(authenticatedRequest<KitchenOrderDto[]>('kitchen/orders')),
    call(authenticatedRequest<MenuItemDto[] | null>('kitchen/menu-items')),
    call(authenticatedRequest<NotificationDto[] | null>('kitchen/notifications')),
  ])
  const orders: KitchenOrder[] = []
  const items: KitchenOrderItem[] = []
  for (const { items: orderItems, ...order } of dtos ?? []) {
    orders.push(order)
    items.push(...(orderItems ?? []))
  }
  return {
    ...snapshot,
    orders,
    items,
    menuItems: (menuItems ?? []).map(toMenuItem),
    notifications: (notifications ?? []).map(toNotification),
  }
}

export const kitchenService: KitchenService = {
  load,
  async execute(_actor, command) {
    let summary: string
    if (command.type === 'start') {
      await post<KitchenOrderItem[]>('kitchen/items/start', { items: command.items })
      summary = `Đã bắt đầu ${command.items.length} món`
    } else if (command.type === 'complete') {
      await post<KitchenOrderItem[]>('kitchen/items/complete', { items: command.items })
      summary = `Đã hoàn thành ${command.items.length} món`
    } else if (command.type === 'reject') {
      await post<KitchenOrderItem[]>(`kitchen/items/${encodeURIComponent(command.itemId)}/reject`, {
        version: command.version,
        reason: command.reason,
      })
      summary = 'Đã từ chối món'
    } else if (command.type === 'set-menu-status') {
      await patch(`kitchen/menu-items/${encodeURIComponent(command.menuItemId)}/status`, {
        status: command.status,
      })
      summary = 'Đã cập nhật trạng thái món'
    } else {
      await post('kitchen/notifications/read', command.ids ? { ids: command.ids } : {})
      summary = 'Đã đánh dấu đã đọc'
    }
    const data = await load()
    return { data, summary: itemActionSummary(command, data, summary) }
  },
  subscribe: () => () => {},
}
