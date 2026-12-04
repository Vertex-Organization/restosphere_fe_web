import { AccountStats } from '../../components/admin/AccountStats'
import { AUDIT_ACTION_LABELS } from '../../components/admin/constants'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import { adminPath } from '../../routes/adminRouter'
import {
  AdminLink,
  DataTable,
  EmptyState,
  Icon,
  PageHeader,
  RoleBadge,
  StatusBadge,
} from '../../components/admin/ui'

const quickLinks = [
  { page: 'users', label: 'Tài khoản', icon: 'users' },
  { page: 'roles', label: 'Phân quyền', icon: 'checkCircle' },
  { page: 'restaurant', label: 'Thông tin nhà hàng', icon: 'utensils' },
  { page: 'settings', label: 'Cài đặt', icon: 'edit' },
] as const

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short' })
const dateTimeFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' })

export default function AdminDashboardPage() {
  const { data } = useAdminData()
  if (!data) return null
  const recent = [...data.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)

  return (
    <div className="a-overview">
      <PageHeader
        title="Tổng quan hệ thống"
        description={data.restaurant.name || 'Theo dõi hoạt động quản trị nhà hàng.'}
      />
      <AccountStats />
      <nav className="a-overview-links" aria-label="Thao tác quản trị">
        {quickLinks.map(({ page, label, icon }) => (
          <AdminLink key={page} to={adminPath(page)}>
            <Icon name={icon} size={18} />
            <span>{label}</span>
            <Icon name="chevronRight" size={14} />
          </AdminLink>
        ))}
      </nav>
      <div className="a-overview-panels">
        <section className="a-panel">
          <header>
            <div className="a-panel-heading">
              <span className="a-section-icon">
                <Icon name="users" size={18} />
              </span>
              <div>
                <h2>Tài khoản gần đây</h2>
              </div>
            </div>
            <AdminLink
              className="a-text-link"
              to={adminPath('users')}
              aria-label="Xem tất cả tài khoản"
            >
              Xem tất cả <Icon name="arrowRight" size={14} />
            </AdminLink>
          </header>
          <DataTable
            labels={['Tài khoản', 'Vai trò', 'Trạng thái', 'Ngày tạo']}
            empty={!recent.length}
            emptyText="Danh sách nhân viên chưa có tài khoản."
          >
            <>
              {recent.map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="a-person">
                      <span className="a-avatar a-avatar--soft">{user.initials}</span>
                      <div>
                        <strong>
                          <AdminLink to={adminPath('users/detail', user.id)}>
                            {user.fullName}
                          </AdminLink>
                        </strong>
                        <small>{user.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <RoleBadge role={user.role} />
                  </td>
                  <td>
                    <StatusBadge status={user.status} />
                  </td>
                  <td>{dateFormat.format(new Date(user.createdAt))}</td>
                </tr>
              ))}
            </>
          </DataTable>
        </section>
        <section className="a-panel a-overview-activity">
          <header>
            <div className="a-panel-heading">
              <span className="a-section-icon">
                <Icon name="history" size={18} />
              </span>
              <div>
                <h2>Hoạt động quản trị gần đây</h2>
              </div>
            </div>
            <AdminLink className="a-text-link" to={adminPath('audit-logs')}>
              Mở nhật ký <Icon name="arrowRight" size={14} />
            </AdminLink>
          </header>
          {data.auditLogs.length ? (
            <ol className="a-admin-activity">
              {[...data.auditLogs]
                .sort((a, b) => b.at.localeCompare(a.at))
                .slice(0, 5)
                .map((log) => (
                  <li key={log.id}>
                    <div>
                      <p>
                        {AUDIT_ACTION_LABELS[log.action]} · {log.target}
                      </p>
                      <small>
                        {log.actor} ·{' '}
                        <time dateTime={log.at}>{dateTimeFormat.format(new Date(log.at))}</time>
                      </small>
                    </div>
                    <span
                      className={`a-badge a-badge--${log.result === 'SUCCESS' ? 'success' : 'danger'}`}
                    >
                      {log.result === 'SUCCESS' ? 'Thành công' : 'Thất bại'}
                    </span>
                  </li>
                ))}
            </ol>
          ) : (
            <EmptyState
              title="Chưa có dữ liệu nhật ký"
              description="Chưa có hoạt động quản trị nào."
            />
          )}
        </section>
      </div>
    </div>
  )
}
