import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { useManagerUser } from '../../api/manager/auth'
import {
  customerAdmin,
  validateCustomer,
  type Customer,
  type CustomerInput,
  type CustomerPage,
  type CustomerStatus,
} from '../../api/manager/customers'
import { dateLabel } from '../../api/manager/dates'
import { Dialog } from '../../components/billing/ui'
import { DataTable, Filter, Icon, PageHeading, Panel, Search } from '../../components/manager/ui'
import { Badge } from '../../components/manager/ui'

const EMPTY: CustomerInput = {
  fullName: '',
  phone: '',
  email: '',
  birthday: '',
  marketingConsent: false,
  note: '',
}
const fromCustomer = (c: Customer): CustomerInput => ({
  fullName: c.fullName,
  phone: c.phone,
  email: c.email ?? '',
  birthday: c.birthday ?? '',
  marketingConsent: c.marketingConsent,
  note: c.note ?? '',
})
const reason = (error: unknown, fallback: string) =>
  error instanceof ApiError
    ? error.detail || error.message
    : error instanceof Error
      ? error.message
      : fallback

function CustomerDialog({
  customer,
  onClose,
  onSaved,
}: {
  customer?: Customer
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const id = useId()
  const [draft, setDraft] = useState<CustomerInput>(customer ? fromCustomer(customer) : EMPTY)
  const [problem, setProblem] = useState<{ field: string; message: string }>()
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)

  const set = <K extends keyof CustomerInput>(key: K, value: CustomerInput[K]) => {
    setDraft((old) => ({ ...old, [key]: value }))
    if (problem?.field === key) setProblem(undefined)
  }
  const fail = (field: string, message: string) => {
    setProblem({ field, message })
    requestAnimationFrame(() => document.getElementById(`${id}-${field}`)?.focus())
  }
  async function submit() {
    if (busy.current) return
    const check = validateCustomer(draft)
    if (check) return fail(check.field, check.message)
    busy.current = true
    setSaving(true)
    try {
      if (customer) await customerAdmin.update(customer.id, draft)
      else await customerAdmin.create(draft)
      onSaved(customer ? 'Đã cập nhật khách hàng.' : 'Đã thêm khách hàng.')
    } catch (error) {
      const field =
        error instanceof ApiError ? (error.field ?? Object.keys(error.errors ?? {})[0]) : ''
      const message =
        error instanceof ApiError && field && error.errors?.[field]
          ? error.errors[field]
          : error instanceof ApiError && error.status === 409
            ? 'Số điện thoại này đã thuộc về một khách hàng khác.'
            : reason(error, 'Không lưu được khách hàng.')
      fail(field || 'phone', message)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  const error = (field: string) =>
    problem?.field === field && (
      <span className="k-field-error" role="alert">
        {problem.message}
      </span>
    )
  const input = (field: keyof CustomerInput, label: string, type = 'text', maxLength?: number) => (
    <div className="k-field">
      <label className="k-label" htmlFor={`${id}-${field}`}>
        {label}
      </label>
      <input
        id={`${id}-${field}`}
        className="k-input"
        type={type}
        maxLength={maxLength}
        value={String(draft[field])}
        disabled={saving}
        aria-invalid={problem?.field === field || undefined}
        onChange={(event) => set(field, event.target.value as never)}
      />
      {error(field)}
    </div>
  )

  return (
    <Dialog
      wide
      title={customer ? 'Sửa khách hàng' : 'Thêm khách hàng'}
      subtitle="Thông tin dùng để xác nhận đặt bàn và chăm sóc khách quen."
      onClose={onClose}
      onSubmit={() => void submit()}
      footer={
        <>
          <button
            type="button"
            className="k-btn k-btn--secondary"
            disabled={saving}
            onClick={onClose}
          >
            Hủy
          </button>
          <button type="submit" className="k-btn k-btn--primary" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu khách hàng'}
          </button>
        </>
      }
    >
      <div className="m-customer-form">
        {input('fullName', 'Họ tên *', 'text', 150)}
        {input('phone', 'Số điện thoại *', 'tel', 20)}
        {input('email', 'Email', 'email', 254)}
        {input('birthday', 'Ngày sinh', 'date')}
        <div className="k-field m-customer-wide">
          <label className="k-label" htmlFor={`${id}-note`}>
            Ghi chú nội bộ
          </label>
          <textarea
            id={`${id}-note`}
            className="k-input"
            rows={3}
            maxLength={1000}
            value={draft.note}
            disabled={saving}
            onChange={(event) => set('note', event.target.value)}
          />
          {error('note')}
        </div>
        <label className="m-check-row m-customer-wide">
          <input
            type="checkbox"
            checked={draft.marketingConsent}
            disabled={saving}
            onChange={(event) => set('marketingConsent', event.target.checked)}
          />
          Khách đồng ý nhận ưu đãi
        </label>
      </div>
    </Dialog>
  )
}

export default function CustomersPage() {
  const user = useManagerUser()!
  const [query, setQuery] = useState('')
  const [debounced, setDebounced] = useState('')
  const [status, setStatus] = useState<CustomerStatus | ''>('')
  const [page, setPage] = useState(0)
  const [result, setResult] = useState<CustomerPage>()
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [editing, setEditing] = useState<Customer | 'new'>()
  const [toggling, setToggling] = useState<Customer>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const canEdit = user.role === 'MANAGER'

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query), 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    customerAdmin.list({ query: debounced, status, page }, controller.signal).then(
      (next) => {
        setResult(next)
        setError('')
      },
      (reasonValue: unknown) => {
        if (!controller.signal.aborted)
          setError(reason(reasonValue, 'Không tải được danh sách khách hàng.'))
      },
    )
    return () => controller.abort()
  }, [debounced, status, page, reloadKey])

  const reload = useCallback(() => setReloadKey((n) => n + 1), [])
  const saved = (message: string) => {
    setEditing(undefined)
    setNotice(message)
    reload()
  }
  async function toggle(customer: Customer) {
    if (busy) return
    setBusy(true)
    try {
      const next: CustomerStatus = customer.status === 'ACTIVE' ? 'LOCKED' : 'ACTIVE'
      await customerAdmin.setStatus(customer.id, next)
      setNotice(next === 'LOCKED' ? 'Đã khóa khách hàng.' : 'Đã mở khóa khách hàng.')
      setToggling(undefined)
      reload()
    } catch (reasonValue) {
      setToggling(undefined)
      setError(reason(reasonValue, 'Không đổi được trạng thái khách hàng.'))
    } finally {
      setBusy(false)
    }
  }

  const rows = result?.items ?? []
  const loading = !result && !error
  return (
    <>
      <PageHeading
        title="Khách hàng"
        description="Hồ sơ khách đặt bàn, lịch sử ghé thăm và trạng thái tài khoản."
        actions={
          canEdit && (
            <button
              type="button"
              className="k-btn k-btn--primary"
              onClick={() => setEditing('new')}
            >
              <Icon name="plusCircle" />
              Thêm khách hàng
            </button>
          )
        }
      />
      <Panel
        title="Danh sách khách hàng"
        aside={<span className="m-muted">{result ? `${result.totalItems} khách hàng` : ''}</span>}
      >
        <div className="m-toolbar">
          <Search
            label="Tìm khách hàng"
            value={query}
            onChange={(value) => {
              setQuery(value)
              setPage(0)
            }}
            placeholder="Tìm tên, số điện thoại, email…"
          />
          <Filter
            label="Trạng thái"
            value={status}
            onChange={(value) => {
              setStatus(value as CustomerStatus | '')
              setPage(0)
            }}
            options={[
              { value: '', label: 'Tất cả trạng thái' },
              { value: 'ACTIVE', label: 'Đang hoạt động' },
              { value: 'LOCKED', label: 'Đã khóa' },
            ]}
          />
        </div>
        {error && (
          <p className="k-field-error" role="alert">
            {error}{' '}
            <button type="button" className="m-text-link" onClick={reload}>
              Thử lại
            </button>
          </p>
        )}
        {loading ? (
          <div className="m-empty" aria-busy="true">
            <span className="k-spinner" />
            Đang tải khách hàng…
          </div>
        ) : (
          <DataTable
            headers={[
              'Khách hàng',
              'Liên hệ',
              'Lượt đặt',
              'Ghé gần nhất',
              'Trạng thái',
              canEdit ? 'Thao tác' : '',
            ]}
            empty={!rows.length}
          >
            {rows.map((customer) => (
              <tr
                key={customer.id}
                className={customer.status === 'LOCKED' ? 'm-row-muted' : undefined}
              >
                <td>
                  <strong>{customer.fullName}</strong>
                  {customer.note && <small className="m-muted">{customer.note}</small>}
                </td>
                <td>
                  <div>{customer.phone}</div>
                  {customer.email && <small className="m-muted">{customer.email}</small>}
                </td>
                <td className="m-num">{customer.reservationCount}</td>
                <td>{customer.lastVisitAt ? dateLabel(customer.lastVisitAt) : '—'}</td>
                <td>
                  <Badge tone={customer.status === 'ACTIVE' ? 'success' : 'neutral'}>
                    {customer.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã khóa'}
                  </Badge>
                </td>
                {canEdit && (
                  <td>
                    <div className="m-icon-actions">
                      <button
                        type="button"
                        className="m-icon-btn"
                        title="Chỉnh sửa"
                        aria-label={`Chỉnh sửa ${customer.fullName}`}
                        onClick={() => setEditing(customer)}
                      >
                        <Icon name="edit" size={16} />
                      </button>
                      <button
                        type="button"
                        className={`m-icon-btn${customer.status === 'ACTIVE' ? ' m-danger' : ''}`}
                        title={
                          customer.status === 'ACTIVE' ? 'Khóa khách hàng' : 'Mở khóa khách hàng'
                        }
                        aria-label={`${customer.status === 'ACTIVE' ? 'Khóa' : 'Mở khóa'} ${customer.fullName}`}
                        onClick={() => setToggling(customer)}
                      >
                        <Icon
                          name={customer.status === 'ACTIVE' ? 'xCircle' : 'checkCircle'}
                          size={16}
                        />
                      </button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </DataTable>
        )}
        {result && result.totalPages > 1 && (
          <div className="m-table-footer m-menu-pager">
            <span>
              Trang {result.page + 1} / {result.totalPages}
            </span>
            <div>
              <button
                type="button"
                className="k-btn k-btn--secondary"
                disabled={result.page <= 0}
                onClick={() => setPage(result.page - 1)}
              >
                Trước
              </button>
              <button
                type="button"
                className="k-btn k-btn--secondary"
                disabled={result.page + 1 >= result.totalPages}
                onClick={() => setPage(result.page + 1)}
              >
                Sau
              </button>
            </div>
          </div>
        )}
        {notice && (
          <p className="m-muted" role="status">
            {notice}
          </p>
        )}
      </Panel>
      {editing && (
        <CustomerDialog
          key={editing === 'new' ? 'new' : editing.id}
          customer={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(undefined)}
          onSaved={saved}
        />
      )}
      {toggling && (
        <Dialog
          title={toggling.status === 'ACTIVE' ? 'Khóa khách hàng?' : 'Mở khóa khách hàng?'}
          subtitle={
            toggling.status === 'ACTIVE'
              ? `“${toggling.fullName}” sẽ không đặt bàn trực tuyến được cho đến khi mở khóa. Lịch sử đặt bàn vẫn được giữ.`
              : `“${toggling.fullName}” sẽ đặt bàn trực tuyến trở lại.`
          }
          onClose={() => setToggling(undefined)}
          onSubmit={() => void toggle(toggling)}
          footer={
            <>
              <button
                type="button"
                className="k-btn k-btn--secondary"
                onClick={() => setToggling(undefined)}
              >
                Hủy
              </button>
              <button
                type="submit"
                className={`k-btn ${toggling.status === 'ACTIVE' ? 'k-btn--danger' : 'k-btn--primary'}`}
                disabled={busy}
              >
                {toggling.status === 'ACTIVE' ? 'Khóa khách hàng' : 'Mở khóa'}
              </button>
            </>
          }
        >
          <p className="m-muted">Có thể đổi lại bất cứ lúc nào.</p>
        </Dialog>
      )}
    </>
  )
}
