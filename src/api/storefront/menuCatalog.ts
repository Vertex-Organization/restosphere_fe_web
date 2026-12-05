import { matchesSearch } from '../manager/labels'
import type { MenuItem } from '../manager/types'
import { visibilityOf, type MenuMeta, type MenuVisibility } from './menuMeta'

export const MENU_SORTS = [
  { value: 'updated', label: 'Mới cập nhật' },
  { value: 'name-asc', label: 'Tên A–Z' },
  { value: 'name-desc', label: 'Tên Z–A' },
  { value: 'price-asc', label: 'Giá tăng dần' },
  { value: 'price-desc', label: 'Giá giảm dần' },
] as const
export type MenuSort = (typeof MENU_SORTS)[number]['value']

export interface MenuQuery {
  query: string
  category: string
  /** '' = every visible or draft dish; archived dishes only appear when asked for. */
  visibility: MenuVisibility | ''
  sort: MenuSort
}

export const MENU_PAGE_SIZE = 8

export function queryMenu(items: MenuItem[], metas: Record<string, MenuMeta>, q: MenuQuery) {
  const rows = items.filter((item) => {
    const visibility = visibilityOf(item, metas[item.id])
    return (
      matchesSearch(q.query, item.name) &&
      (!q.category || item.categoryId === q.category) &&
      (q.visibility ? visibility === q.visibility : visibility !== 'ARCHIVED')
    )
  })
  const byName = (a: MenuItem, b: MenuItem) => a.name.localeCompare(b.name, 'vi')
  const order: Record<MenuSort, (a: MenuItem, b: MenuItem) => number> = {
    updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt) || byName(a, b),
    'name-asc': byName,
    'name-desc': (a, b) => byName(b, a),
    'price-asc': (a, b) => a.price - b.price || byName(a, b),
    'price-desc': (a, b) => b.price - a.price || byName(a, b),
  }
  return rows.sort(order[q.sort])
}

export function paginate<T>(rows: T[], page: number, size = MENU_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(Math.max(1, page), pages)
  return { rows: rows.slice((current - 1) * size, current * size), page: current, pages }
}
