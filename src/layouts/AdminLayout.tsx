import type { ReactNode } from 'react'
import type { AuthUser } from '../api/auth'
import { adminSignOut } from '../api/admin/auth'
import { SelectMenu } from '../components/shared/SelectMenu'
import { ErrorState, Icon, LoadingState } from '../components/admin/ui'
import { useAdminData } from '../hooks/admin/AdminDataProvider'
import { adminPath, useAdminUrl, type AdminPage } from '../routes/adminRouter'
import { WORKSPACES } from '../routes/staffRouter'
import { StaffWorkspace, type StaffNavItem } from './StaffWorkspace'
import { WorkspacePageSearch } from './WorkspacePageSearch'

const NAV_ITEMS: (Omit<StaffNavItem, 'to'> & { page: AdminPage })[] = [
  { page: 'dashboard', label: 'Tổng quan', icon: 'board', group: 'Quản trị' },
  { page: 'users', label: 'Tài khoản', icon: 'users', group: 'Người dùng' },
  { page: 'roles', label: 'Phân quyền', icon: 'checkCircle' },
  { page: 'restaurant', label: 'Thông tin nhà hàng', icon: 'utensils', group: 'Nhà hàng' },
  { page: 'content', label: 'Trang nội dung', icon: 'clipboard' },
  { page: 'settings', label: 'Cài đặt', icon: 'edit' },
  { page: 'audit-logs', label: 'Nhật ký hoạt động', icon: 'history' },
  { page: 'profile', label: 'Cá nhân', icon: 'user', group: 'Tài khoản' },
]

const ADMIN_TITLES: Record<AdminPage, string> = {
  dashboard: 'Tổng quan',
  users: 'Quản lý tài khoản',
  'users/new': 'Tạo tài khoản',
  'users/detail': 'Chi tiết tài khoản',
  'users/status': 'Đổi trạng thái tài khoản',
  roles: 'Phân quyền',
  'roles/assign': 'Gán vai trò',
  restaurant: 'Thông tin nhà hàng',
  content: 'Trang nội dung',
  'content/new': 'Thêm trang nội dung',
  'content/edit': 'Chỉnh sửa trang nội dung',
  settings: 'Cài đặt',
  'audit-logs': 'Nhật ký hoạt động',
  profile: 'Cá nhân',
  search: 'Tìm trang',
}

export function AdminLayout({
  page,
  user,
  children,
}: {
  page: AdminPage | 'not-found'
  user: AuthUser
  children: ReactNode
}) {
  const { data, loading, error, reload } = useAdminData()
  const { url } = useAdminUrl()
  const title = page === 'not-found' ? 'Không tìm thấy trang' : ADMIN_TITLES[page]
  const nav = NAV_ITEMS.map((item) => ({
    ...item,
    to: adminPath(item.page),
    current: item.page === page || page.startsWith(`${item.page}/`),
  }))

  return (
    <StaffWorkspace
      className="a-app"
      mainClassName="a-shell"
      contentClassName="a-content"
      mainId="admin-main"
      routeKey={page}
      scrollKey={url}
      title={title}
      workspace="Không gian quản trị"
      role="Quản trị hệ thống"
      name={user.fullName}
      restaurant={data?.restaurant.name}
      home={adminPath('dashboard')}
      profile={adminPath('profile')}
      search={adminPath('search')}
      signOut={adminSignOut}
      nav={nav}
      tools={
        <div className="a-role-switcher">
          <Icon name="refresh" size={15} />
          <SelectMenu
            value={WORKSPACES.ADMIN.base}
            options={[
              { value: WORKSPACES.ADMIN.base, label: 'Admin' },
              { value: '/', label: 'Trang khách' },
            ]}
            buttonLabel="Chuyển giao diện"
            listLabel="Chuyển giao diện"
            onChange={(next) => window.location.assign(next)}
          />
        </div>
      }
    >
      {page === 'search' ? (
        <WorkspacePageSearch pages={nav} />
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading ? (
        <LoadingState />
      ) : (
        children
      )}
    </StaffWorkspace>
  )
}
