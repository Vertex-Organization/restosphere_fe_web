import { WORKSPACES } from './staffRouter'

export const ADMIN_BASE = WORKSPACES.ADMIN.base
export const adminPages = [
  'dashboard',
  'users',
  'users/new',
  'users/detail',
  'users/status',
  'roles',
  'roles/assign',
  'restaurant',
  'settings',
  'content',
  'content/new',
  'content/edit',
  'audit-logs',
  'profile',
  'search',
] as const
export type AdminPage = (typeof adminPages)[number]

export const isAdminPath = (pathname: string) =>
  pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`)
export { navigate, useKitchenUrl as useAdminUrl } from './kitchenRouter'

export function adminPath(page: AdminPage, userId?: string, contentId?: string) {
  const path = page === 'dashboard' ? ADMIN_BASE : `${ADMIN_BASE}/${page}`
  const query = new URLSearchParams()
  if (userId) query.set('user', userId)
  if (contentId) query.set('page', contentId)
  return query.size ? `${path}?${query}` : path
}

export function matchAdminRoute(pathname: string): AdminPage | 'not-found' {
  const path = pathname.replace(/\/+$/, '')
  if (!isAdminPath(path)) return 'not-found'
  if (path === ADMIN_BASE) return 'dashboard'
  const rest = path.slice(`${ADMIN_BASE}/`.length)
  return adminPages.includes(rest as AdminPage) && rest !== 'dashboard'
    ? (rest as AdminPage)
    : 'not-found'
}
