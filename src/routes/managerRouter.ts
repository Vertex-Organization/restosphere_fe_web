import { WORKSPACES } from './staffRouter'

export { navigate, useKitchenUrl as useManagerUrl } from './kitchenRouter'

export const MANAGER_BASE = WORKSPACES.MANAGER.base
export const isManagerPath = (path: string) =>
  path === MANAGER_BASE || path.startsWith(`${MANAGER_BASE}/`)
export const managerPages = [
  'dashboard',
  'reservations',
  'tables',
  'orders',
  'kitchen',
  'employees',
  'shifts',
  'menu',
  'menu-new',
  'menu-edit',
  'menu-delete',
  'categories',
  'banners',
  'customers',
  'discounts',
  'approvals',
  'incidents',
  'reports',
  'notifications',
  'profile',
  'search',
] as const
export type ManagerPage = (typeof managerPages)[number]

const MENU_BASE = `${MANAGER_BASE}/menu`

export function managerPath(page: ManagerPage, id?: string) {
  if (page === 'menu-new') return `${MENU_BASE}/new`
  if (page === 'menu-edit' || page === 'menu-delete') {
    return id ? `${MENU_BASE}/${encodeURIComponent(id)}/${page.slice(5)}` : MENU_BASE
  }
  const route = page === 'dashboard' ? '' : page === 'categories' ? '/menu/categories' : `/${page}`
  return `${MANAGER_BASE}${route}${id ? `?id=${encodeURIComponent(id)}` : ''}`
}

export function matchManagerMenuItem(path: string) {
  if (!path.startsWith(`${MENU_BASE}/`)) return null
  const match = /^([^/]+)\/(edit|delete)$/.exec(path.slice(MENU_BASE.length + 1))
  if (!match) return null

  try {
    return {
      id: decodeURIComponent(match[1]),
      page: match[2] === 'edit' ? ('menu-edit' as const) : ('menu-delete' as const),
    }
  } catch {
    return null
  }
}

export function matchManagerRoute(path: string): ManagerPage | 'not-found' {
  if (path === MANAGER_BASE) return 'dashboard'
  if (path === `${MENU_BASE}/categories`) return 'categories'
  if (path === `${MENU_BASE}/new`) return 'menu-new'
  const item = matchManagerMenuItem(path)
  if (item) return item.page
  if (!isManagerPath(path)) return 'not-found'
  const rest = path.slice(`${MANAGER_BASE}/`.length)
  return managerPages.includes(rest as ManagerPage) &&
    rest !== 'dashboard' &&
    rest !== 'categories' &&
    !rest.startsWith('menu-')
    ? (rest as ManagerPage)
    : 'not-found'
}
