import type { MenuItem } from '../manager/types'
import { createLocalStore, isRecord } from './store'

/** Per-dish flags the backend does not store yet. `hidden` = draft, kept off the storefront. */
export interface MenuMeta {
  featured?: boolean
  hidden?: boolean
}
export type MenuVisibility = 'ACTIVE' | 'DRAFT' | 'ARCHIVED'

const store = createLocalStore<Record<string, MenuMeta>>('restosphere.menu.meta.v1', {}, isRecord)

export const useMenuMeta = store.use

export function patchMenuMeta(id: string, patch: MenuMeta) {
  const all = store.get()
  store.set({ ...all, [id]: { ...all[id], ...patch } })
}

/** Archived = discontinued on the backend; otherwise the local draft flag decides. */
export function visibilityOf(item: Pick<MenuItem, 'status'>, meta?: MenuMeta): MenuVisibility {
  if (item.status === 'DISCONTINUED') return 'ARCHIVED'
  return meta?.hidden ? 'DRAFT' : 'ACTIVE'
}

export const VISIBILITY_LABELS: Record<MenuVisibility, string> = {
  ACTIVE: 'Đang hiển thị',
  DRAFT: 'Bản nháp',
  ARCHIVED: 'Đã lưu trữ',
}
