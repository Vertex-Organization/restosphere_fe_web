import type { ReactNode } from 'react'
import { managerSignOut, useManagerUser } from '../api/manager/auth'
import { useManagerData } from '../hooks/manager/ManagerDataProvider'
import { Icon } from '../components/manager/ui'
import type { IconName } from '../components/billing/Icon'
import { StaffWorkspace } from './StaffWorkspace'
import { WorkspacePageSearch } from './WorkspacePageSearch'
import { managerPath, useManagerUrl, type ManagerPage } from '../routes/managerRouter'

const NAV: {
  page: ManagerPage
  label: string
  icon: IconName
  children?: ManagerPage[]
  group?: string
}[] = [
  { page: 'dashboard', label: 'Tổng quan', icon: 'board', group: 'Hôm nay' },
  { page: 'reservations', label: 'Đặt bàn', icon: 'clipboard', group: 'Vận hành' },
  { page: 'tables', label: 'Bàn & khu vực', icon: 'users' },
  { page: 'orders', label: 'Đơn hàng', icon: 'list' },
  { page: 'kitchen', label: 'Giám sát bếp', icon: 'cookingPot' },
  { page: 'approvals', label: 'Chờ duyệt', icon: 'checkCircle' },
  { page: 'incidents', label: 'Sự cố', icon: 'clipboard' },
  {
    page: 'menu',
    label: 'Món ăn',
    icon: 'utensils',
    children: ['menu-new', 'menu-edit', 'menu-delete'],
    group: 'Thực đơn',
  },
  { page: 'categories', label: 'Danh mục', icon: 'list' },
  { page: 'banners', label: 'Ảnh quảng bá', icon: 'image', group: 'Cửa hàng' },
  { page: 'customers', label: 'Khách hàng', icon: 'users', group: 'Khách hàng' },
  { page: 'employees', label: 'Nhân viên', icon: 'user', group: 'Nhân sự' },
  { page: 'shifts', label: 'Ca làm', icon: 'clipboard' },
  { page: 'discounts', label: 'Mã giảm giá', icon: 'percent', group: 'Kinh doanh' },
  { page: 'reports', label: 'Báo cáo', icon: 'cash' },
]
const MANAGER_TITLES: Record<ManagerPage, string> = {
  dashboard: 'Tổng quan',
  reservations: 'Quản lý đặt bàn',
  tables: 'Bàn & khu vực',
  orders: 'Giám sát đơn hàng',
  kitchen: 'Giám sát bếp',
  employees: 'Nhân viên',
  shifts: 'Ca làm',
  menu: 'Thực đơn',
  'menu-new': 'Thêm món ăn',
  'menu-edit': 'Chỉnh sửa món ăn',
  'menu-delete': 'Xóa món ăn',
  categories: 'Danh mục thực đơn',
  banners: 'Ảnh quảng bá',
  customers: 'Khách hàng',
  discounts: 'Mã giảm giá',
  approvals: 'Chờ duyệt',
  incidents: 'Sự cố',
  reports: 'Doanh thu & báo cáo',
  notifications: 'Thông báo',
  profile: 'Cá nhân',
  search: 'Tìm trang',
}
export function ManagerLayout({
  page,
  children,
}: {
  page: ManagerPage | 'not-found'
  children: ReactNode
}) {
  const { data, error, notice, refresh, dismiss } = useManagerData()
  const { url } = useManagerUrl()
  const user = useManagerUser()!
  const pending =
    (data?.tableChanges.filter((a) => a.status === 'PENDING').length ?? 0) +
    (data?.approvals.filter((a) => a.status === 'PENDING').length ?? 0)
  const unread = data?.notifications.filter((n) => !n.readBy.includes(user.id)).length ?? 0
  const nav = NAV.map(({ children, ...item }) => ({
    ...item,
    to: managerPath(item.page),
    current: page !== 'not-found' && (page === item.page || children?.includes(page)),
    count: item.page === 'approvals' ? pending : 0,
  }))

  return (
    <StaffWorkspace
      className={page === 'dashboard' ? 'kds m-app m-v2' : 'kds m-app m-workspace m-v2'}
      mainClassName="m-main"
      contentClassName="m-content"
      mainId="manager-main"
      routeKey={page}
      scrollKey={url}
      title={page === 'not-found' ? 'Không tìm thấy trang' : MANAGER_TITLES[page]}
      workspace="Không gian quản lý"
      role="Quản lý nhà hàng"
      name={user.name}
      restaurant="The Sea’s Crown"
      home={managerPath('dashboard')}
      profile={managerPath('profile')}
      search={managerPath('search')}
      signOut={managerSignOut}
      notifications={{ to: managerPath('notifications'), unread }}
      nav={nav}
      tools={
        error &&
        data && (
          <button
            type="button"
            className="m-sync-warn"
            title={error}
            aria-label="Lần đồng bộ gần nhất thất bại. Thử lại"
            onClick={() => void refresh()}
          >
            <Icon name="offline" size={14} />
            <span>Mất kết nối · Thử lại</span>
          </button>
        )
      }
      overlay={
        notice && (
          <div className="m-toast" role="status">
            <Icon name="checkCircle" />
            <span>{notice}</span>
            <button type="button" aria-label="Đóng thông báo" onClick={dismiss}>
              <Icon name="close" size={14} />
            </button>
          </div>
        )
      }
    >
      {page === 'search' ? (
        <WorkspacePageSearch
          pages={[
            ...nav,
            { to: managerPath('notifications'), icon: 'bell', label: 'Thông báo' },
            { to: managerPath('profile'), icon: 'user', label: 'Cá nhân' },
            ...(user.permissions.includes('menu.manage')
              ? [{ to: managerPath('menu-new'), icon: 'plusCircle' as const, label: 'Thêm món ăn' }]
              : []),
          ]}
        />
      ) : error && !data ? (
        <div className="m-load-error" role="alert">
          <Icon name="offline" size={24} />
          <h1>Không tải được dữ liệu</h1>
          <p>{error}</p>
          <button
            type="button"
            className="k-btn k-btn--primary"
            onClick={() => {
              void refresh()
            }}
          >
            Thử tải lại
          </button>
        </div>
      ) : !data ? (
        <div className="m-empty" aria-busy="true">
          <span className="k-spinner" />
          Đang tải dữ liệu nhà hàng…
        </div>
      ) : (
        children
      )}
    </StaffWorkspace>
  )
}
