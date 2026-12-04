import { useState, type FormEvent } from 'react'
import { AccountStats } from '../../components/admin/AccountStats'
import {
  ADMIN_ROLES,
  type AccountStatus,
  type AdminRole,
  type AdminUser,
} from '../../api/admin/types'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import { useAdminUser } from '../../api/admin/auth'
import { ApiError } from '../../api/client'
import { adminPath, navigate } from '../../routes/adminRouter'
import {
  AdminLink,
  Button,
  DataTable,
  Field,
  PageHeader,
  RoleBadge,
  SectionCard,
  StatusBadge,
} from '../../components/admin/ui'
import { SelectMenu } from '../../components/shared/SelectMenu'
import { ROLE_LABELS } from '../../components/admin/constants'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_PATTERN = /^\+?[0-9]{8,15}$/
const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  role: 'WAITER' as AdminRole | '',
  password: '',
}
type FormErrors = {
  fullName?: string
  email?: string
  phone?: string
  password?: string
  role?: string
  form?: string
}

const normalizePhone = (raw: string) => {
  const phone = raw.replace(/[\s().-]/g, '')
  return phone.startsWith('+84') ? `0${phone.slice(3)}` : phone
}

function validate(form: typeof EMPTY_FORM): FormErrors {
  const fullName = form.fullName.trim()
  const email = form.email.trim()
  const phone = normalizePhone(form.phone.trim())
  const errors: FormErrors = {}
  if (fullName.length < 2 || fullName.length > 150)
    errors.fullName = 'Nhập họ tên từ 2 đến 150 ký tự.'
  if (!EMAIL_PATTERN.test(email) || email.length > 254) errors.email = 'Nhập email hợp lệ.'
  if (phone ? !PHONE_PATTERN.test(phone) : form.role !== 'ADMIN')
    errors.phone = 'Nhập số điện thoại hợp lệ (8–15 chữ số).'
  if (form.password.length < 6 || form.password.length > 128)
    errors.password = 'Mật khẩu từ 6 đến 128 ký tự.'
  if (!form.role) errors.role = 'Chọn vai trò.'
  return errors
}

function createError(reason: unknown): FormErrors {
  if (reason instanceof ApiError) {
    if (reason.status === 409)
      return reason.detail?.includes('điện thoại')
        ? { phone: 'Số điện thoại này đã có tài khoản.' }
        : { email: 'Email này đã có tài khoản.' }
    if (reason.status === 400) return { form: 'Thông tin chưa hợp lệ.' }
    if (reason.status === 401 || reason.status === 403)
      return { form: 'Bạn không có quyền tạo tài khoản.' }
  }
  return { form: reason instanceof Error ? reason.message : 'Không tạo được tài khoản.' }
}

export default function AdminUsersPage({
  view = 'list',
  accountId = '',
}: {
  view?: 'list' | 'new' | 'detail' | 'status'
  accountId?: string
}) {
  const { data } = useAdminData()
  const [query, setQuery] = useState('')
  const [role, setRole] = useState<AdminRole | ''>('')
  const [status, setStatus] = useState<AccountStatus | ''>('')
  const [page, setPage] = useState(1)
  const users = data?.users ?? []
  const selected = users.find((user) => user.id === accountId)
  const filtered = users.filter(
    (user) =>
      `${user.fullName} ${user.email} ${user.phone ?? ''}`
        .toLocaleLowerCase('vi')
        .includes(query.toLocaleLowerCase('vi')) &&
      (!role || user.role === role) &&
      (!status || user.status === status),
  )
  const pages = Math.max(1, Math.ceil(filtered.length / 5))
  const current = Math.min(page, pages)
  const rows = filtered.slice((current - 1) * 5, current * 5)
  const [createdEmail, setCreatedEmail] = useState('')
  if (view === 'new') return <CreateAccountPage onCreated={setCreatedEmail} />
  if (view !== 'list') {
    return selected ? (
      <AccountDetailPage
        key={`${view}:${selected.id}`}
        account={selected}
        confirming={view === 'status'}
      />
    ) : (
      <PageHeader
        title="Không tìm thấy tài khoản"
        description="Tài khoản này không có trong danh sách nhân viên."
        actions={<BackToAccounts />}
      />
    )
  }
  return (
    <>
      <PageHeader
        title="Quản lý nhân viên"
        description="Tìm kiếm, lọc và quản lý quyền truy cập tài khoản nhân viên."
        actions={
          <AdminLink className="a-button a-button--primary" to={adminPath('users/new')}>
            Tạo tài khoản
          </AdminLink>
        }
      />
      {createdEmail && <p role="status">Đã tạo tài khoản {createdEmail}.</p>}
      <p>Đặt lại mật khẩu chưa được máy chủ hỗ trợ.</p>
      <AccountStats />
      <section className="a-panel a-users-panel">
        <div className="a-toolbar">
          <input
            className="a-input"
            aria-label="Tìm tài khoản"
            placeholder="Tên, email hoặc số điện thoại"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
          />
          <SelectMenu
            value={role}
            options={[
              { value: '', label: 'Tất cả vai trò' },
              ...ADMIN_ROLES.map((item) => ({ value: item, label: ROLE_LABELS[item] })),
            ]}
            buttonLabel="Lọc vai trò"
            listLabel="Lọc vai trò"
            onChange={(next) => {
              setRole(next as AdminRole | '')
              setPage(1)
            }}
          />
          <SelectMenu
            value={status}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'ACTIVE', label: 'Hoạt động' },
              { value: 'LOCKED', label: 'Đã khóa' },
            ]}
            buttonLabel="Lọc trạng thái"
            listLabel="Lọc trạng thái"
            onChange={(next) => {
              setStatus(next as AccountStatus | '')
              setPage(1)
            }}
          />
        </div>
        <DataTable
          labels={['Tài khoản', 'Vai trò', 'Trạng thái', 'Ngày tạo', '']}
          empty={!rows.length}
          emptyText="Không có tài khoản phù hợp."
        >
          <>
            {rows.map((user) => (
              <tr key={user.id}>
                <td>
                  <strong>{user.fullName}</strong>
                  <div>{user.email}</div>
                  {user.phone && <div>{user.phone}</div>}
                </td>
                <td>
                  <RoleBadge role={user.role} />
                </td>
                <td>
                  <StatusBadge status={user.status} />
                </td>
                <td>{new Date(user.createdAt).toLocaleDateString('vi-VN')}</td>
                <td>
                  <AdminLink
                    className="a-button a-button--secondary"
                    to={adminPath('users/detail', user.id)}
                    aria-label={`Xem chi tiết ${user.fullName}`}
                  >
                    Xem chi tiết
                  </AdminLink>
                </td>
              </tr>
            ))}
          </>
        </DataTable>
        <div className="a-toolbar">
          <Button disabled={current <= 1} onClick={() => setPage(current - 1)}>
            Trước
          </Button>
          <span>
            {current} / {pages}
          </span>
          <Button disabled={current >= pages} onClick={() => setPage(current + 1)}>
            Sau
          </Button>
        </div>
      </section>
    </>
  )
}

function BackToAccounts() {
  return (
    <AdminLink className="a-button a-button--secondary" to={adminPath('users')}>
      Về danh sách tài khoản
    </AdminLink>
  )
}

function AccountDetailPage({ account, confirming }: { account: AdminUser; confirming: boolean }) {
  const { execute } = useAdminData()
  const me = useAdminUser()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const self = account.id === me?.id
  const locking = account.status === 'ACTIVE'
  const action = locking ? 'Khóa tài khoản' : 'Mở khóa tài khoản'
  const details = adminPath('users/detail', account.id)

  const changeStatus = async () => {
    if (busy || self) return
    const currentUrl = window.location.href
    setBusy(true)
    setError('')
    try {
      await execute({ type: 'user.status', id: account.id, status: locking ? 'LOCKED' : 'ACTIVE' })
      if (window.location.href === currentUrl) navigate(details, { replace: true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không lưu được trạng thái.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader
        title={confirming && !self ? action : account.fullName}
        description={confirming && !self ? account.fullName : account.email}
        actions={<BackToAccounts />}
      />
      <SectionCard title="Thông tin tài khoản" icon="user">
        <dl className="a-facts">
          <div>
            <dt>Email</dt>
            <dd>{account.email}</dd>
          </div>
          <div>
            <dt>Số điện thoại</dt>
            <dd>{account.phone || 'Chưa cung cấp'}</dd>
          </div>
          <div>
            <dt>Vai trò</dt>
            <dd>
              <RoleBadge role={account.role} />
            </dd>
          </div>
          <div>
            <dt>Trạng thái</dt>
            <dd>
              <StatusBadge status={account.status} />
            </dd>
          </div>
          <div>
            <dt>Ngày tạo</dt>
            <dd>{new Date(account.createdAt).toLocaleDateString('vi-VN')}</dd>
          </div>
        </dl>
      </SectionCard>
      <SectionCard
        title={confirming && !self ? 'Xác nhận thay đổi' : 'Quyền truy cập'}
        icon="checkCircle"
      >
        <div className="a-form">
          {self ? (
            <p>Không thể tự khóa tài khoản của mình.</p>
          ) : confirming ? (
            <p>
              {locking
                ? 'Tài khoản sẽ không thể đăng nhập sau khi khóa.'
                : 'Tài khoản có thể đăng nhập trở lại sau khi mở khóa.'}
            </p>
          ) : null}
          {error && confirming && (
            <p className="a-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="a-page-actions a-task-actions">
            {confirming && !self ? (
              <>
                {busy ? (
                  <Button disabled>Hủy</Button>
                ) : (
                  <AdminLink className="a-button a-button--secondary" to={details}>
                    Hủy
                  </AdminLink>
                )}
                <Button
                  tone={locking ? 'danger' : 'primary'}
                  disabled={busy}
                  onClick={changeStatus}
                >
                  {busy ? 'Đang lưu…' : 'Xác nhận'}
                </Button>
              </>
            ) : (
              <>
                <AdminLink
                  className="a-button a-button--secondary"
                  to={adminPath('roles/assign', account.id)}
                >
                  Mở phân quyền
                </AdminLink>
                {!self && (
                  <AdminLink
                    className={`a-button a-button--${locking ? 'danger' : 'secondary'}`}
                    to={adminPath('users/status', account.id)}
                  >
                    {action}
                  </AdminLink>
                )}
              </>
            )}
          </div>
        </div>
      </SectionCard>
    </>
  )
}

function CreateAccountPage({ onCreated }: { onCreated: (email: string) => void }) {
  const { execute } = useAdminData()
  const [form, setForm] = useState(EMPTY_FORM)
  const [formErrors, setFormErrors] = useState<FormErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const changeForm = (key: keyof typeof EMPTY_FORM, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setFormErrors((current) => ({ ...current, [key]: undefined, form: undefined }))
  }
  const createUser = async (event: FormEvent) => {
    event.preventDefault()
    if (submitting) return
    const errors = validate(form)
    setFormErrors(errors)
    if (Object.keys(errors).length || !form.role) return
    const email = form.email.trim()
    const currentUrl = window.location.href
    setSubmitting(true)
    try {
      await execute({
        type: 'user.create',
        user: {
          fullName: form.fullName.trim(),
          email,
          phone: normalizePhone(form.phone.trim()) || undefined,
          role: form.role,
          password: form.password,
        },
      })
      onCreated(email)
      if (window.location.href === currentUrl) navigate(adminPath('users'), { replace: true })
    } catch (reason) {
      setFormErrors(createError(reason))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Tạo tài khoản nhân viên"
        description="Nhập thông tin đăng nhập và chọn vai trò cho nhân viên."
        actions={<BackToAccounts />}
      />
      <SectionCard title="Thông tin đăng nhập" icon="user" className="a-task-card">
        <form className="a-form" onSubmit={createUser} noValidate>
          <Field label="Họ và tên" error={formErrors.fullName}>
            <input
              className="a-input"
              value={form.fullName}
              onChange={(event) => changeForm('fullName', event.target.value)}
            />
          </Field>
          <Field label="Email" error={formErrors.email}>
            <input
              className="a-input"
              type="email"
              value={form.email}
              onChange={(event) => changeForm('email', event.target.value)}
            />
          </Field>
          <Field label="Số điện thoại" error={formErrors.phone}>
            <input
              className="a-input"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(event) => changeForm('phone', event.target.value)}
            />
          </Field>
          <Field label="Mật khẩu" error={formErrors.password}>
            <input
              className="a-input"
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(event) => changeForm('password', event.target.value)}
            />
          </Field>
          <Field label="Vai trò" error={formErrors.role}>
            <SelectMenu
              block
              value={form.role}
              options={ADMIN_ROLES.map((item) => ({ value: item, label: ROLE_LABELS[item] }))}
              buttonLabel="Vai trò"
              listLabel="Vai trò"
              onChange={(next) => changeForm('role', next)}
            />
          </Field>
          {formErrors.form && (
            <p className="a-form-error" role="alert">
              {formErrors.form}
            </p>
          )}
          <div className="a-page-actions a-task-actions">
            <Button type="submit" tone="primary" disabled={submitting}>
              {submitting ? 'Đang tạo…' : 'Tạo tài khoản'}
            </Button>
          </div>
        </form>
      </SectionCard>
    </>
  )
}
