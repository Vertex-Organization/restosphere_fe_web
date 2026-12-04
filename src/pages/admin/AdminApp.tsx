import { useEffect, type ReactNode } from 'react'
import type { AuthUser } from '../../api/auth'
import { AdminDataProvider } from '../../hooks/admin/AdminDataProvider'
import { useStaffGate } from '../../hooks/staff/useStaffGate'
import { AdminLayout } from '../../layouts/AdminLayout'
import { Button, Icon } from '../../components/admin/ui'
import { useAdminUser } from '../../api/admin/auth'
import {
  adminPath,
  matchAdminRoute,
  navigate,
  useAdminUrl,
  type AdminPage,
} from '../../routes/adminRouter'
import AdminDashboardPage from './AdminDashboardPage'
import AdminUsersPage from './AdminUsersPage'
import AdminRolesPage from './AdminRolesPage'
import AdminRestaurantPage from './AdminRestaurantPage'
import AdminSettingsPage from './AdminSettingsPage'
import AdminContentPage from './AdminContentPage'
import AdminAuditLogsPage from './AdminAuditLogsPage'
import { StaffProfile } from '../../components/shared/StaffProfile'
import '../../components/admin/admin.css'
import '../../components/admin/refresh.css'
import '../../components/admin/adminPages.css'

function renderPage(page: AdminPage | 'not-found', user: AuthUser, accountId: string): ReactNode {
  switch (page) {
    case 'dashboard':
      return <AdminDashboardPage />
    case 'users':
      return <AdminUsersPage />
    case 'users/new':
      return <AdminUsersPage view="new" />
    case 'users/detail':
      return <AdminUsersPage view="detail" accountId={accountId} />
    case 'users/status':
      return <AdminUsersPage view="status" accountId={accountId} />
    case 'roles':
    case 'roles/assign':
      return (
        <AdminRolesPage
          key={accountId}
          assigning={page === 'roles/assign' || !!accountId}
          accountId={accountId}
        />
      )
    case 'restaurant':
      return <AdminRestaurantPage />
    case 'settings':
      return <AdminSettingsPage />
    case 'content':
      return <AdminContentPage />
    case 'content/new':
      return <AdminContentPage view="new" />
    case 'content/edit':
      return <AdminContentPage view="edit" />
    case 'audit-logs':
      return <AdminAuditLogsPage />
    case 'search':
      return null
    case 'profile':
      return (
        <StaffProfile
          name={user.fullName}
          role="Quản trị hệ thống"
          facts={[['Email đăng nhập', user.email]]}
          scope={[
            {
              icon: 'users',
              title: 'Tài khoản và phân quyền',
              detail: 'Quản lý tài khoản nhân viên và xem quyền của từng vai trò.',
            },
            {
              icon: 'utensils',
              title: 'Cấu hình nhà hàng',
              detail: 'Quản lý thông tin nhà hàng và cài đặt hệ thống.',
            },
            {
              icon: 'history',
              title: 'Nhật ký hoạt động',
              detail: 'Tra cứu các hoạt động đã được hệ thống ghi nhận.',
            },
          ]}
        />
      )
    default:
      return (
        <div className="a-empty a-not-found">
          <span className="a-empty-icon">
            <Icon name="alert" size={22} />
          </span>
          <div>
            <h1>Không tìm thấy trang</h1>
            <p>Đường dẫn này không thuộc không gian Admin.</p>
          </div>
          <Button onClick={() => navigate(adminPath('dashboard'))}>Về tổng quan</Button>
        </div>
      )
  }
}

export default function AdminApp() {
  const { pathname, params } = useAdminUrl()
  const route = matchAdminRoute(pathname)
  const user = useAdminUser()

  useEffect(() => {
    const root = document.documentElement
    root.classList.add('a-html')
    root.lang = 'vi'
    root.dataset.type = 'software'
    root.dataset.radius = 'soft'
    const metas = { 'page-type': 'software', 'site-kind': 'software', robots: 'noindex,nofollow' }
    const nodes = Object.entries(metas).map(([name, content]) => {
      const meta = document.createElement('meta')
      meta.name = name
      meta.content = content
      document.head.appendChild(meta)
      return meta
    })
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const oldTheme = theme?.content
    const oldDescription = description?.content
    if (theme) theme.content = '#f3f6f5'
    if (description)
      description.content =
        'RestoSphere Admin: quản lý tài khoản, vai trò và cấu hình cơ bản của nhà hàng.'
    return () => {
      root.classList.remove('a-html')
      delete root.dataset.type
      delete root.dataset.radius
      nodes.forEach((node) => node.remove())
      if (theme && oldTheme) theme.content = oldTheme
      if (description && oldDescription) description.content = oldDescription
    }
  }, [])

  // Sign-in happens once at /staff/login; this workspace only checks the role.
  const blocked = useStaffGate('ADMIN', !!user)
  if (blocked || !user) return blocked

  return (
    <AdminDataProvider>
      <AdminLayout page={route} user={user}>
        {renderPage(route, user, params.get('user') ?? '')}
      </AdminLayout>
    </AdminDataProvider>
  )
}
