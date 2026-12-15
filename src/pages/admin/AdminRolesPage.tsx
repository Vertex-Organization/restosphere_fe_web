import { useMemo, useState, type FormEvent } from 'react'
import { ADMIN_ROLES, type AdminRole, type AdminUser } from '../../api/admin/types'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import { useAdminUser } from '../../api/admin/auth'
import { ApiError } from '../../api/client'
import { adminPath, useAdminUrl } from '../../routes/adminRouter'
import {
  AdminLink,
  Button,
  Field,
  Icon,
  Modal,
  PageHeader,
  RoleBadge,
  SectionCard,
  StatusBadge,
} from '../../components/admin/ui'
import { SelectMenu } from '../../components/shared/SelectMenu'
import { ROLE_LABELS } from '../../components/admin/constants'

const EMPTY_USERS: AdminUser[] = []
const ROLE_ICONS = {
  RECEPTIONIST: 'clipboard',
  WAITER: 'utensils',
  KITCHEN: 'cookingPot',
  CASHIER: 'cash',
  MANAGER: 'board',
  ADMIN: 'checkCircle',
} as const

const ROLE_INFO: Record<AdminRole, { description: string; platform: 'Mobile' | 'Web' }> = {
  RECEPTIONIST: { description: 'Tiếp nhận và điều phối đặt bàn', platform: 'Mobile' },
  WAITER: { description: 'Phục vụ bàn và theo dõi đơn', platform: 'Mobile' },
  KITCHEN: { description: 'Xử lý món ăn tại bếp', platform: 'Web' },
  CASHIER: { description: 'Lập hóa đơn và xử lý thanh toán', platform: 'Web' },
  MANAGER: { description: 'Điều phối hoạt động nhà hàng', platform: 'Web' },
  ADMIN: { description: 'Quản trị tài khoản và cấu hình hệ thống', platform: 'Web' },
}

const assignPath = (role: AdminRole) => `${adminPath('roles/assign')}?role=${role}`
const isAdminRole = (value: string | null): value is AdminRole =>
  ADMIN_ROLES.includes(value as AdminRole)

export default function AdminRolesPage({
  assigning,
  accountId,
}: {
  assigning: boolean
  accountId: string
}) {
  if (assigning) return <AssignRolePage accountId={accountId} />
  return <RolesOverview />
}

function RolesOverview() {
  const { data } = useAdminData()
  const users = data?.users ?? EMPTY_USERS
  const [openRole, setOpenRole] = useState<AdminRole | null>(null)

  return (
    <>
      <PageHeader
        title="Phân quyền"
        description={`${ADMIN_ROLES.length} vai trò quản lý quyền truy cập của nhân viên.`}
        actions={
          <AdminLink className="a-button a-button--primary" to={adminPath('roles/assign')}>
            <Icon name="edit" size={16} /> Gán vai trò
          </AdminLink>
        }
      />
      <div className="a-role-grid">
        {ADMIN_ROLES.map((role) => {
          const count = users.filter((user) => user.role === role).length
          const info = ROLE_INFO[role]
          return (
            <article className="a-role-card a-role-card--clickable" key={role}>
              <div>
                <span className={`a-role-mark a-role-mark--${role.toLowerCase()}`}>
                  <Icon name={ROLE_ICONS[role]} size={18} />
                </span>
                <span className="a-badge a-role-platform">{info.platform}</span>
              </div>
              <h2>
                <button
                  type="button"
                  className="a-role-card__open"
                  onClick={() => setOpenRole(role)}
                  aria-label={`Xem nhân viên vai trò ${ROLE_LABELS[role]}`}
                >
                  {ROLE_LABELS[role]}
                </button>
              </h2>
              <p>{info.description}</p>
              <footer>
                <span>
                  <strong>{count}</strong> tài khoản
                </span>
                <AdminLink
                  className="a-button a-button--secondary a-role-card__assign"
                  to={assignPath(role)}
                  aria-label={`Gán vai trò ${ROLE_LABELS[role]}`}
                >
                  + Gán
                </AdminLink>
              </footer>
            </article>
          )
        })}
      </div>
      {openRole && (
        <RoleMembersModal role={openRole} users={users} onClose={() => setOpenRole(null)} />
      )}
    </>
  )
}

function RoleMembersModal({
  role,
  users,
  onClose,
}: {
  role: AdminRole
  users: AdminUser[]
  onClose: () => void
}) {
  const members = users.filter((user) => user.role === role)
  return (
    <Modal
      title={`Nhân viên vai trò ${ROLE_LABELS[role]}`}
      description={`${members.length} tài khoản · ${ROLE_INFO[role].platform}`}
      onClose={onClose}
      footer={
        <AdminLink className="a-button a-button--primary" to={assignPath(role)}>
          + Gán vai trò {ROLE_LABELS[role]}
        </AdminLink>
      }
    >
      {members.length ? (
        <ul className="a-role-members">
          {members.map((user) => (
            <li key={user.id}>
              <div className="a-person">
                <strong>{user.fullName}</strong>
                <small>{user.email}</small>
              </div>
              <StatusBadge status={user.status} />
              <AdminLink
                className="a-button a-button--secondary"
                to={adminPath('users/detail', user.id)}
                aria-label={`Xem chi tiết ${user.fullName}`}
              >
                Xem chi tiết
              </AdminLink>
            </li>
          ))}
        </ul>
      ) : (
        <p className="a-role-members__empty">Chưa có tài khoản nào thuộc vai trò này.</p>
      )}
    </Modal>
  )
}

function AssignRolePage({ accountId }: { accountId: string }) {
  const { data, execute } = useAdminData()
  const me = useAdminUser()
  const { params } = useAdminUrl()
  const presetRole = params.get('role')
  const [query, setQuery] = useState('')
  const [userId, setUserId] = useState(accountId)
  const [nextRole, setNextRole] = useState<AdminRole | ''>(
    isAdminRole(presetRole) ? presetRole : '',
  )
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const users = data?.users ?? EMPTY_USERS
  const options = useMemo(
    () =>
      users.filter((user) =>
        `${user.fullName} ${user.email}`
          .toLocaleLowerCase('vi')
          .includes(query.toLocaleLowerCase('vi')),
      ),
    [query, users],
  )
  const selected = users.find((user) => user.id === userId)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    setError('')
    setStatus('')
    if (!selected) {
      setError('Chọn một tài khoản cần phân quyền.')
      return
    }
    if (selected.id === me?.id) {
      setError('Không thể tự đổi vai trò của mình.')
      return
    }
    if (!nextRole) {
      setError('Chọn vai trò mới.')
      return
    }
    if (selected.role === nextRole) {
      setError('Chọn một vai trò khác vai trò hiện tại.')
      return
    }
    if (
      selected.role === 'ADMIN' &&
      users.filter((user) => user.role === 'ADMIN' && user.status === 'ACTIVE').length === 1
    ) {
      setError('Không thể thu hồi quyền của Admin đang hoạt động cuối cùng.')
      return
    }
    setBusy(true)
    try {
      await execute({ type: 'user.role', id: selected.id, role: nextRole })
      setStatus('Đã lưu vai trò.')
    } catch (reason) {
      setError(
        reason instanceof ApiError && reason.status === 409
          ? 'Không thể đổi vai trò: tài khoản là Admin hoạt động cuối cùng hoặc đang có bàn/ca làm việc chưa kết thúc.'
          : reason instanceof Error
            ? reason.message
            : 'Không lưu được vai trò.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Gán vai trò tài khoản"
        description="Chọn nhân viên và vai trò mới để cập nhật quyền truy cập."
        actions={
          <AdminLink className="a-button a-button--secondary" to={adminPath('roles')}>
            Về phân quyền
          </AdminLink>
        }
      />
      <SectionCard title="Chọn tài khoản và vai trò" icon="checkCircle" className="a-task-card">
        <form className="a-form" onSubmit={submit} noValidate>
          <Field label="Tìm tài khoản">
            <input
              className="a-input"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setUserId('')
              }}
              placeholder="Tên hoặc email"
            />
          </Field>
          <Field label="Tài khoản">
            <SelectMenu
              block
              value={userId}
              options={[
                { value: '', label: 'Chọn tài khoản' },
                ...options.map((user) => ({
                  value: user.id,
                  label: `${user.fullName} · ${user.email}`,
                })),
              ]}
              buttonLabel="Tài khoản"
              listLabel="Tài khoản"
              onChange={setUserId}
            />
          </Field>
          {selected && (
            <div className="a-current-role">
              <span>Vai trò hiện tại</span>
              <RoleBadge role={selected.role} />
            </div>
          )}
          <Field label="Vai trò mới">
            <SelectMenu
              block
              value={nextRole}
              options={[
                { value: '', label: 'Chọn vai trò' },
                ...ADMIN_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role] })),
              ]}
              buttonLabel="Vai trò mới"
              listLabel="Vai trò mới"
              onChange={(next) => setNextRole(next as AdminRole | '')}
            />
          </Field>
          {nextRole === 'ADMIN' && (
            <p className="a-admin-warning">
              <Icon name="alert" size={16} />
              ADMIN có quyền quản trị cao nhất. Chỉ cấp khi đã xác minh người nhận.
            </p>
          )}
          {error && (
            <p className="a-form-error" role="alert">
              {error}
            </p>
          )}
          {status && (
            <p className="a-inline-warning" role="status">
              {status}
            </p>
          )}
          <div className="a-page-actions a-task-actions">
            <Button type="submit" tone="primary" disabled={busy}>
              {busy ? 'Đang lưu…' : 'Lưu vai trò'}
            </Button>
          </div>
        </form>
      </SectionCard>
    </>
  )
}
