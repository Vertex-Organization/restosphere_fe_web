import { useState } from 'react'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import { ApiError } from '../../api/client'
import { QRCodeSVG } from 'qrcode.react'
import type { AdminCommand, AdminSettings, ClosedDay, DiscountLimits } from '../../api/admin/types'
import { buildVietQr } from '../../api/billing/vietqr'
import {
  Button,
  DataTable,
  DemoNotice,
  Icon,
  PageHeader,
  SectionCard,
} from '../../components/admin/ui'

const TWO_DECIMALS = /^\d+(\.\d{1,2})?$/
const MAX_APPROVAL_LIMIT = 999999999999
const vnd = new Intl.NumberFormat('vi-VN')

function DiscountLimitsCard({ source }: { source: DiscountLimits }) {
  const { execute } = useAdminData()
  const toForm = () => ({
    percent: String(source.cashierDiscountPercent),
    limit: String(source.managerApprovalLimit),
  })
  const [form, setForm] = useState(toForm)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const change = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setMessage('')
  }
  const percent = form.percent === '' ? NaN : Number(form.percent)
  const limit = form.limit === '' ? NaN : Number(form.limit)
  const save = async () => {
    if (!Number.isInteger(percent) || percent < 0 || percent > 100)
      return setMessage('Hạn mức thu ngân là số nguyên từ 0 đến 100.')
    if (!Number.isInteger(limit) || limit < 0 || limit > MAX_APPROVAL_LIMIT)
      return setMessage('Hạn mức Quản lý là số nguyên từ 0 đến 999.999.999.999 đồng.')
    setSaving(true)
    setMessage('')
    try {
      await execute({
        type: 'discountLimits.update',
        limits: { cashierDiscountPercent: percent, managerApprovalLimit: limit },
      })
      setMessage('Đã lưu hạn mức giảm giá.')
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 400) setMessage('Hạn mức chưa hợp lệ.')
      else if (reason instanceof ApiError && (reason.status === 401 || reason.status === 403))
        setMessage('Bạn không có quyền đổi hạn mức.')
      else setMessage(reason instanceof Error ? reason.message : 'Không lưu được hạn mức.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <SectionCard
      icon="percent"
      title="Hạn mức giảm giá"
      description="Áp dụng cho thu ngân và Quản lý. ADMIN không bị giới hạn khi duyệt."
      action={
        <div className="a-page-actions">
          <Button
            disabled={saving}
            onClick={() => {
              setForm(toForm())
              setMessage('')
            }}
          >
            Hủy
          </Button>
          <Button tone="primary" disabled={saving} onClick={save}>
            Lưu hạn mức
          </Button>
        </div>
      }
    >
      <div className="a-setting-row">
        <div>
          <h3>Thu ngân tự giảm tối đa (%)</h3>
          <p>
            Vượt mức này thu ngân phải gửi yêu cầu để Quản lý duyệt. Đặt 0 nếu mọi mức giảm đều cần
            duyệt.
          </p>
        </div>
        <input
          className="a-input"
          type="number"
          min={0}
          max={100}
          step={1}
          aria-label="Thu ngân tự giảm tối đa (%)"
          value={form.percent}
          onChange={(event) => change('percent', event.target.value)}
        />
      </div>
      <div className="a-setting-row">
        <div>
          <h3>Quản lý được duyệt tối đa (đồng / yêu cầu)</h3>
          <p>
            Áp dụng cho giảm giá, hủy món, điều chỉnh hóa đơn và hoàn tiền. Yêu cầu vượt mức chỉ có
            thể bị từ chối.
          </p>
        </div>
        <label className="a-compact-field a-field">
          <span className="a-sr-only">Quản lý được duyệt tối đa (đồng / yêu cầu)</span>
          <input
            className="a-input"
            type="number"
            min={0}
            step={1000}
            value={form.limit}
            onChange={(event) => change('limit', event.target.value)}
          />
          <small>{Number.isFinite(limit) ? `${vnd.format(limit)} ₫` : '—'}</small>
        </label>
      </div>
      {message && (
        <p className="a-inline-warning a-form-message" role="status">
          {message}
        </p>
      )}
    </SectionCard>
  )
}

const dayMonthYear = (isoDate: string) => isoDate.split('-').reverse().join('/')

const addDays = (isoDate: string, days: number) => {
  const date = new Date(`${isoDate}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const closedRange = (day: Pick<ClosedDay, 'startDate' | 'endDate'>) =>
  day.startDate === day.endDate
    ? dayMonthYear(day.startDate)
    : `${dayMonthYear(day.startDate)} – ${dayMonthYear(day.endDate)}`

/** Separate from the online switch: a closed day blocks bookings on every channel, staff included. */
function ClosedDaysCard({
  source,
  timezone,
  bookingWindowDays,
}: {
  source: ClosedDay[]
  timezone: string
  bookingWindowDays: number
}) {
  const { execute } = useAdminData()
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: timezone })
  const firstClosable = addDays(today, bookingWindowDays + 1)
  const empty = { startDate: '', endDate: '', reason: '' }
  const [form, setForm] = useState(empty)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const upcoming = source.filter((day) => day.endDate >= today)
  const change = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setMessage('')
  }
  const run = async (command: AdminCommand, done: string) => {
    setBusy(true)
    setMessage('')
    try {
      await execute(command)
      setMessage(done)
      return true
    } catch (reason) {
      setMessage(
        reason instanceof ApiError && reason.detail ? reason.detail : 'Không lưu được ngày nghỉ.',
      )
      return false
    } finally {
      setBusy(false)
    }
  }
  const add = async () => {
    if (!form.startDate) return setMessage('Chọn ngày bắt đầu nghỉ.')
    const closedDay = {
      ...form,
      endDate: form.endDate || form.startDate,
      reason: form.reason.trim(),
    }
    if (
      await run(
        { type: 'closedDay.create', closedDay },
        `Đã thêm ngày nghỉ ${closedRange(closedDay)}.`,
      )
    )
      setForm(empty)
  }
  return (
    <SectionCard
      icon="flag"
      title="Ngày nghỉ"
      description="Không nhận đặt bàn ở mọi kênh (web, điện thoại, tại quầy) vào các ngày này. Độc lập với công tắc nhận đặt bàn trực tuyến."
    >
      <div className="a-setting-row">
        <div>
          <h3>Thêm ngày nghỉ</h3>
          <p>
            Chỉ khai từ ngày {dayMonthYear(firstClosable)} trở đi, ngoài khoảng khách đang đặt được.
            Bỏ trống "Đến ngày" nếu chỉ nghỉ một ngày. Không thêm được nếu còn lịch đặt đang hoạt
            động trong khoảng này.
          </p>
        </div>
        <div className="a-page-actions">
          <label className="a-compact-field">
            <span className="a-sr-only">Nghỉ từ ngày</span>
            <input
              className="a-input"
              type="date"
              min={firstClosable}
              aria-label="Nghỉ từ ngày"
              value={form.startDate}
              onChange={(event) => change('startDate', event.target.value)}
            />
          </label>
          <label className="a-compact-field">
            <span className="a-sr-only">Đến ngày</span>
            <input
              className="a-input"
              type="date"
              min={form.startDate || firstClosable}
              aria-label="Đến ngày"
              value={form.endDate}
              onChange={(event) => change('endDate', event.target.value)}
            />
          </label>
          <label className="a-compact-field">
            <span className="a-sr-only">Lý do hiển thị cho khách</span>
            <input
              className="a-input"
              maxLength={150}
              placeholder="Lý do (không bắt buộc)"
              aria-label="Lý do hiển thị cho khách"
              value={form.reason}
              onChange={(event) => change('reason', event.target.value)}
            />
          </label>
          <Button tone="primary" disabled={busy} onClick={add}>
            Thêm ngày nghỉ
          </Button>
        </div>
      </div>
      <DataTable
        labels={['Ngày nghỉ', 'Lý do', '']}
        empty={upcoming.length === 0}
        emptyText="Chưa có ngày nghỉ nào sắp tới."
      >
        {upcoming.map((day) => (
          <tr key={day.id}>
            <td>{closedRange(day)}</td>
            <td>{day.reason || '—'}</td>
            <td>
              <Button
                tone="danger"
                disabled={busy}
                aria-label={`Xóa ngày nghỉ ${closedRange(day)}`}
                onClick={() =>
                  run(
                    { type: 'closedDay.delete', id: day.id },
                    `Đã xóa ngày nghỉ ${closedRange(day)}.`,
                  )
                }
              >
                Xóa
              </Button>
            </td>
          </tr>
        ))}
      </DataTable>
      {message && (
        <p className="a-inline-warning a-form-message" role="status">
          {message}
        </p>
      )}
    </SectionCard>
  )
}

const BANK_BIN = /^\d{6}$/
const BANK_ACCOUNT = /^\d{6,20}$/

/** Shows the QR a guest would scan at the counter, so a wrong BIN or account is seen before saving. */
function StaticQrPreview({ billing }: { billing: AdminSettings['billing'] }) {
  const payload = buildVietQr({
    bin: billing.bankBin ?? '',
    accountNumber: billing.bankAccount,
  })
  return (
    <div className="a-setting-row">
      <div>
        <h3>Xem trước QR chuyển khoản</h3>
        <p>
          {payload
            ? 'Quét thử bằng ứng dụng ngân hàng để kiểm tra đúng tài khoản nhà hàng.'
            : 'Nhập đủ mã BIN và số tài khoản để xem trước.'}
        </p>
      </div>
      {payload && (
        <QRCodeSVG
          className="a-qr-preview"
          value={payload}
          size={160}
          level="M"
          marginSize={2}
          role="img"
          aria-label="QR chuyển khoản tĩnh của nhà hàng"
        />
      )}
    </div>
  )
}

export default function AdminSettingsPage() {
  const { data, execute } = useAdminData()
  const source = data?.settings
  const [settings, setSettings] = useState(() => source)
  const [message, setMessage] = useState('')
  if (!settings || !source) return null
  const update = <K extends keyof typeof settings>(key: K, value: (typeof settings)[K]) => {
    setSettings((current) => (current ? { ...current, [key]: value } : current))
    setMessage('')
  }
  const save = async () => {
    if (
      settings.noShowMinutes < 5 ||
      settings.noShowMinutes > 120 ||
      settings.bufferMinutes < 0 ||
      settings.bufferMinutes > 60
    )
      return setMessage('Số phút no-show từ 5 đến 120, số phút đệm từ 0 đến 60.')
    if (
      !Number.isInteger(settings.bookingWindowDays) ||
      settings.bookingWindowDays < 1 ||
      settings.bookingWindowDays > 365
    )
      return setMessage('Số ngày được đặt trước là số nguyên từ 1 đến 365.')
    if (
      settings.billing.serviceChargePercent < 0 ||
      settings.billing.serviceChargePercent > 30 ||
      settings.billing.vatPercent < 0 ||
      settings.billing.vatPercent > 20
    )
      return setMessage('Phí dịch vụ từ 0 đến 30%, VAT từ 0 đến 20%.')
    if (
      !TWO_DECIMALS.test(String(settings.billing.serviceChargePercent)) ||
      !TWO_DECIMALS.test(String(settings.billing.vatPercent))
    )
      return setMessage('Phí dịch vụ và VAT chỉ được tối đa 2 chữ số thập phân.')
    if (settings.billing.bankAccount && !BANK_ACCOUNT.test(settings.billing.bankAccount))
      return setMessage('Số tài khoản chỉ gồm chữ số, dài 6 đến 20 ký tự (hoặc để trống).')
    if (settings.billing.bankBin && !BANK_BIN.test(settings.billing.bankBin))
      return setMessage('Mã BIN gồm đúng 6 chữ số (hoặc để trống).')
    try {
      await execute({ type: 'settings.update', settings })
      setMessage('Đã lưu cài đặt.')
    } catch (reason) {
      setMessage(
        reason instanceof ApiError && reason.status === 409
          ? 'Đang có hóa đơn chưa thanh toán nên chưa đổi được phí dịch vụ/VAT. Hãy đổi sau khi các bàn đã thanh toán.'
          : reason instanceof Error
            ? reason.message
            : 'Không lưu được cài đặt.',
      )
    }
  }
  return (
    <>
      <PageHeader
        title="Cài đặt"
        description="Các thiết lập nhỏ gọn phù hợp với tính năng đang tồn tại."
        actions={
          <>
            <Button
              onClick={() => {
                setSettings(source)
                setMessage('')
              }}
            >
              Hủy thay đổi
            </Button>
            <Button tone="primary" onClick={save}>
              Lưu cài đặt
            </Button>
          </>
        }
      />
      <DemoNotice>
        Không có SMTP password hoặc cấu hình bí mật nào được lưu trên trình duyệt.
      </DemoNotice>
      <div className="a-settings-stack">
        <SectionCard
          icon="clipboard"
          title="Đặt bàn trực tuyến"
          description="Customer Web đang có luồng gửi yêu cầu đặt bàn."
        >
          <div className="a-setting-row">
            <div>
              <h3>Nhận yêu cầu đặt bàn</h3>
              <p>Cho phép khách gửi yêu cầu qua biểu mẫu hiện có.</p>
            </div>
            <label className="a-switch">
              <input
                type="checkbox"
                checked={settings.onlineReservations}
                onChange={(event) => update('onlineReservations', event.target.checked)}
              />
              <span aria-hidden="true" />
            </label>
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Thời gian giữ bàn</h3>
              <p>Giá trị hiển thị cho quy trình giữ bàn; cần Backend áp dụng vào nghiệp vụ.</p>
            </div>
            <label className="a-compact-field">
              <span className="a-sr-only">Thời gian giữ bàn</span>
              <select
                className="a-select"
                value={settings.tableHoldMinutes}
                onChange={(event) => update('tableHoldMinutes', Number(event.target.value))}
              >
                <option value={10}>10 phút</option>
                <option value={15}>15 phút</option>
                <option value={20}>20 phút</option>
                <option value={30}>30 phút</option>
              </select>
            </label>
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Chờ khách trễ (no-show)</h3>
              <p>Sau số phút này lễ tân mới được đánh dấu không đến.</p>
            </div>
            <label className="a-compact-field">
              <span className="a-sr-only">Số phút chờ no-show</span>
              <input
                className="a-input"
                type="number"
                min={5}
                max={120}
                value={settings.noShowMinutes}
                onChange={(event) => update('noShowMinutes', Number(event.target.value))}
              />
            </label>
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Thời gian đệm giữa hai lượt đặt</h3>
              <p>Dùng khi xếp hoặc đổi bàn để tránh trùng giờ.</p>
            </div>
            <label className="a-compact-field">
              <span className="a-sr-only">Số phút đệm</span>
              <input
                className="a-input"
                type="number"
                min={0}
                max={60}
                value={settings.bufferMinutes}
                onChange={(event) => update('bufferMinutes', Number(event.target.value))}
              />
            </label>
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Đặt trước tối đa (ngày)</h3>
              <p>
                Áp dụng cho web, điện thoại và tại quầy. Ví dụ 7 ngày: hôm nay 26/11 thì đặt được
                đến hết 03/12.
              </p>
            </div>
            <label className="a-compact-field">
              <span className="a-sr-only">Số ngày được đặt trước</span>
              <input
                className="a-input"
                type="number"
                min={1}
                max={365}
                step={1}
                value={settings.bookingWindowDays}
                onChange={(event) => update('bookingWindowDays', Number(event.target.value))}
              />
            </label>
          </div>
        </SectionCard>
        {data?.closedDays && (
          <ClosedDaysCard
            source={data.closedDays}
            timezone={source.timezone}
            bookingWindowDays={source.bookingWindowDays}
          />
        )}
        <SectionCard
          icon="cash"
          title="Thanh toán"
          description="Giá trị Thu ngân sẽ đọc khi Backend có cấu hình chung."
        >
          <div className="a-setting-row">
            <div>
              <h3>Phí dịch vụ (%)</h3>
            </div>
            <input
              className="a-input"
              type="number"
              min={0}
              max={30}
              aria-label="Phí dịch vụ phần trăm"
              value={settings.billing.serviceChargePercent}
              onChange={(event) =>
                update('billing', {
                  ...settings.billing,
                  serviceChargePercent: Number(event.target.value),
                })
              }
            />
          </div>
          <div className="a-setting-row">
            <div>
              <h3>VAT (%)</h3>
            </div>
            <input
              className="a-input"
              type="number"
              min={0}
              max={20}
              aria-label="VAT phần trăm"
              value={settings.billing.vatPercent}
              onChange={(event) =>
                update('billing', { ...settings.billing, vatPercent: Number(event.target.value) })
              }
            />
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Tài khoản nhận chuyển khoản</h3>
              <p>Chỉ số tài khoản công khai, không nhập mật khẩu.</p>
            </div>
            <input
              className="a-input"
              aria-label="Tài khoản nhận chuyển khoản"
              value={settings.billing.bankAccount}
              onChange={(event) =>
                update('billing', { ...settings.billing, bankAccount: event.target.value })
              }
            />
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Mã BIN ngân hàng</h3>
              <p>6 chữ số theo Napas (ví dụ 970436 cho Vietcombank), dùng để tạo QR tĩnh.</p>
            </div>
            <input
              className="a-input"
              inputMode="numeric"
              maxLength={6}
              aria-label="Mã BIN ngân hàng"
              value={settings.billing.bankBin ?? ''}
              onChange={(event) =>
                update('billing', { ...settings.billing, bankBin: event.target.value })
              }
            />
          </div>
          <StaticQrPreview billing={settings.billing} />
        </SectionCard>
        {data?.discountLimits && <DiscountLimitsCard source={data.discountLimits} />}
        <SectionCard
          icon="bell"
          title="Email thông báo"
          description="Trạng thái tích hợp dịch vụ gửi email."
        >
          <div className="a-integration-state">
            <span>
              <Icon name="offline" size={18} />
            </span>
            <div>
              <h3>SMTP chưa được tích hợp</h3>
              <p>
                Source chưa có API quản trị SMTP an toàn. Cấu hình người gửi và mật khẩu không được
                mở tại Frontend.
              </p>
            </div>
            <strong>Chưa kết nối</strong>
          </div>
          <div className="a-setting-row is-disabled">
            <div>
              <h3>Gửi email thông báo</h3>
              <p>Tùy chọn sẽ khả dụng khi Backend có dịch vụ email.</p>
            </div>
            <label className="a-switch">
              <input
                type="checkbox"
                checked={settings.emailNotifications}
                disabled
                onChange={() => undefined}
              />
              <span aria-hidden="true" />
            </label>
          </div>
        </SectionCard>
        <SectionCard
          icon="edit"
          title="Cài đặt chung"
          description="Giá trị hiển thị đang được các module sử dụng."
        >
          <div className="a-setting-row">
            <div>
              <h3>Múi giờ hệ thống</h3>
              <p>Dùng để hiển thị thời gian trong Admin Web.</p>
            </div>
            <select
              className="a-select"
              value={settings.timezone}
              onChange={(event) => update('timezone', event.target.value)}
            >
              <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh</option>
            </select>
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Đơn vị tiền tệ</h3>
              <p>Đồng bộ với dữ liệu thanh toán khi Backend hỗ trợ cấu hình chung.</p>
            </div>
            <select
              className="a-select"
              value={settings.currency}
              onChange={(event) => update('currency', event.target.value)}
            >
              <option value="VND">VND</option>
            </select>
          </div>
        </SectionCard>
        {message && (
          <p className="a-inline-warning a-form-message" role="status">
            {message}
          </p>
        )}
      </div>
    </>
  )
}
