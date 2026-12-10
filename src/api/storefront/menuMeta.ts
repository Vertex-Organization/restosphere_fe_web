import { authenticatedRequest } from '../auth'
import { apiRequest } from '../client'
import type { MenuItem } from '../manager/types'
import { createRemoteStore } from './store'

/** Per-dish flags kept on the server. `hidden` = draft, kept off the storefront. */
export interface MenuMeta {
  featured?: boolean
  hidden?: boolean
}
export type MenuVisibility = 'ACTIVE' | 'DRAFT' | 'ARCHIVED'

interface MenuMetaDto {
  menuItemId: string
  featured: boolean
  hidden: boolean
}

const toRecord = (rows: MenuMetaDto[]) =>
  Object.fromEntries(rows.map((r) => [r.menuItemId, { featured: r.featured, hidden: r.hidden }]))

export const loadMenuMeta = async () =>
  toRecord(await apiRequest<MenuMetaDto[]>('/storefront/menu-meta'))

const store = createRemoteStore<Record<string, MenuMeta>>({}, loadMenuMeta)

export const useMenuMeta = store.use

export async function patchMenuMeta(id: string, patch: MenuMeta) {
  await authenticatedRequest<unknown>(`storefront/manage/menu-meta/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })
  await store.refresh()
}

/** Archived = discontinued on the backend; otherwise the draft flag decides. */
export function visibilityOf(item: Pick<MenuItem, 'status'>, meta?: MenuMeta): MenuVisibility {
  if (item.status === 'DISCONTINUED') return 'ARCHIVED'
  return meta?.hidden ? 'DRAFT' : 'ACTIVE'
}

export const VISIBILITY_LABELS: Record<MenuVisibility, string> = {
  ACTIVE: 'Đang hiển thị',
  DRAFT: 'Bản nháp',
  ARCHIVED: 'Đã lưu trữ',
}
