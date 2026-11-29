import { useState } from 'react'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import { ApiError } from '../../api/client'
import { QRCodeSVG } from 'qrcode.react'
import type { AdminSettings, ClosedDay, ReservationRules } from '../../api/admin/types'
import {
  RULE_FIELDS,
  RULE_LIMITS,
  apiFieldErrors,
  groupDepositHint,
  rulesToForm,
  todayIn,
  upcomingClosedDays,
  validateClosedDay,
  validateReservationRules,
  type FieldErrors,
  type RuleField,
} from '../../api/admin/reservationRules'
import { buildVietQr } from '../../api/billing/vietqr'
import { formatDayKey } from '../../components/kitchen/format'
import { DayField } from '../../components/shared/DayField'
import { SelectMenu } from '../../components/shared/SelectMenu'
import { Button, DemoNotice, Icon, PageHeader, SectionCard } from '../../components/admin/ui'

const TWO_DECIMALS = /^\d+(\.\d{1,2})?$/

const RULE_LABELS: Record<RuleField, string> = {
  bookingWindowDays: 'Đặt trước tối đa (ngày)',
  depositRatePercent: 'Tỷ lệ cọc món đặt trước (%)',
  groupGuestThreshold: 'Số khách tính là đoàn',
  groupDepositAmount: 'Tiền cọc đoàn (đ)',
}

function errorText(reason: unknown, fallback: string) {
  if (reason instanceof ApiError) return reason.detail || reason.message
  return reason instanceof Error ? reason.message : fallback
}

function ReservationRulesCard({ source }: { source: ReservationRules }) {
  const { execute } = useAdminData()
  const [form, setForm] = useState(() => rulesToForm(source))
  const [errors, setErrors] = useState<FieldErrors<RuleField>>({})
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const change = (field: RuleField, value: string) => {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => ({ ...current, [field]: undefined }))
    setMessage('')
  }
  const save = async () => {
    const result = validateReservationRules(form)
    setErrors(result.errors)
    setMessage('')
    if (!result.rules) return
    setSaving(true)
    try {
      await execute({ type: 'reservationRules.update', rules: result.rules })
      setMessage('Đã lưu quy định đặt bàn.')
    } catch (reason) {
      const fieldErrors = reason instanceof ApiError ? apiFieldErrors(reason, RULE_FIELDS) : {}
      setErrors(fieldErrors)
      if (!Object.keys(fieldErrors).length)
        setMessage(errorText(reason, 'Không lưu được quy định đặt bàn.'))
    } finally {
      setSaving(false)
    }
  }
  return (
    <SectionCard
      icon="clipboard"
      title="Quy định đặt bàn"
      description="Cọc = số lớn hơn giữa (tạm tính món đặt trước × tỷ lệ) và tiền cọc đoàn khi đủ số khách."
      action={
        <Button tone="primary" disabled={saving} onClick={save}>
          Lưu
        </Button>
      }
    >
      {RULE_FIELDS.map((field) => (
        <div className="a-setting-row" key={field}>
          <div>
            <h3>{RULE_LABELS[field]}</h3>
          </div>
          <label className="a-compact-field a-field">
            <span className="a-sr-only">{RULE_LABELS[field]}</span>
            <input
              className="a-input"
              type="number"
              inputMode="numeric"
              min={RULE_LIMITS[field].min}
              max={RULE_LIMITS[field].max}
              step={field === 'groupDepositAmount' ? 1000 : 1}
              value={form[field]}
              aria-invalid={Boolean(errors[field])}
              onChange={(event) => change(field, event.target.value)}
            />
            {errors[field] ? (
              <small className="a-field-error" role="alert">
                {errors[field]}
              </small>
            ) : (
              field === 'groupDepositAmount' && <small>{groupDepositHint(form[field])}</small>
            )}
          </label>
        </div>
      ))}
      {message && (
        <p className="a-inline-warning a-form-message" role="status">
          {message}
        </p>
      )}
    </SectionCard>
  )
}

function ClosedDaysCard({ days, timeZone }: { days: ClosedDay[]; timeZone: string }) {
  const { execute } = useAdminData()
  const [now] = useState(() => Date.now())
  const [day, setDay] = useState('')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<FieldErrors<'day' | 'reason'>>({})
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const upcoming = upcomingClosedDays(days, todayIn(timeZone, now))
  const add = async () => {
    const dayError = validateClosedDay(day, todayIn(timeZone, Date.now()))
    setErrors(dayError ? { day: dayError } : {})
    setMessage('')
    if (dayError) return
    setBusy(true)
    try {
      const trimmed = reason.trim()
      await execute({
        type: 'closedDay.create',
        closedDay: trimmed ? { day, reason: trimmed } : { day },
      })
      setDay('')
      setReason('')
      setMessage('Đã thêm ngày nghỉ.')
    } catch (error) {
      const fieldErrors =
        error instanceof ApiError && error.status === 400
          ? apiFieldErrors(error, ['day', 'reason'] as const)
          : {}
      setErrors(fieldErrors)
      if (!Object.keys(fieldErrors).length)
        setMessage(errorText(error, 'Không thêm được ngày nghỉ.'))
    } finally {
      setBusy(false)
    }
  }
  const remove = async (id: string) => {
    setBusy(true)
    setMessage('')
    try {
      await execute({ type: 'closedDay.delete', id })
      setMessage('Đã xóa ngày nghỉ.')
    } catch (error) {
      setMessage(errorText(error, 'Không xóa được ngày nghỉ.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <SectionCard
      icon="history"
      title="Ngày nghỉ"
      description="Khách không đặt bàn được vào các ngày nghỉ đã khai báo."
    >
      <div className="a-setting-row">
        <div>
          <DayField value={day} label="Ngày nghỉ" onChange={(value) => setDay(value)} />
          {errors.day && (
            <small className="a-field-error" role="alert">
              {errors.day}
            </small>
          )}
        </div>
        <label className="a-compact-field a-field">
          <span className="a-sr-only">Lý do</span>
          <input
            className="a-input"
            placeholder="Lý do (không bắt buộc)"
            value={reason}
            aria-invalid={Boolean(errors.reason)}
            onChange={(event) => setReason(event.target.value)}
          />
          {errors.reason && (
            <small className="a-field-error" role="alert">
              {errors.reason}
            </small>
          )}
        </label>
        <Button tone="primary" disabled={busy} onClick={add}>
          Lưu
        </Button>
      </div>
      {upcoming.length ? (
        upcoming.map((item) => (
          <div className="a-setting-row" key={item.id}>
            <div>
              <h3>{formatDayKey(item.day)}</h3>
              {item.reason && <p>{item.reason}</p>}
            </div>
            <Button
              tone="danger"
              disabled={busy}
              aria-label={`Xóa ngày nghỉ ${formatDayKey(item.day)}`}
              onClick={() => remove(item.id)}
            >
              Xóa
            </Button>
          </div>
        ))
      ) : (
        <p>Chưa có ngày nghỉ sắp tới.</p>
      )}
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
              <SelectMenu
                value={String(settings.tableHoldMinutes)}
                options={[
                  { value: '10', label: '10 phút' },
                  { value: '15', label: '15 phút' },
                  { value: '20', label: '20 phút' },
                  { value: '30', label: '30 phút' },
                ]}
                buttonLabel="Thời gian giữ bàn"
                listLabel="Thời gian giữ bàn"
                onChange={(next) => update('tableHoldMinutes', Number(next))}
              />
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
        </SectionCard>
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
        {data?.reservationRules && <ReservationRulesCard source={data.reservationRules} />}
        {data?.closedDays && <ClosedDaysCard days={data.closedDays} timeZone={source.timezone} />}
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
            <SelectMenu
              value={settings.timezone}
              options={[{ value: 'Asia/Ho_Chi_Minh', label: 'Asia/Ho_Chi_Minh' }]}
              buttonLabel="Múi giờ hệ thống"
              listLabel="Múi giờ hệ thống"
              onChange={(next) => update('timezone', next)}
            />
          </div>
          <div className="a-setting-row">
            <div>
              <h3>Đơn vị tiền tệ</h3>
              <p>Đồng bộ với dữ liệu thanh toán khi Backend hỗ trợ cấu hình chung.</p>
            </div>
            <SelectMenu
              value={settings.currency}
              options={[{ value: 'VND', label: 'VND' }]}
              buttonLabel="Đơn vị tiền tệ"
              listLabel="Đơn vị tiền tệ"
              onChange={(next) => update('currency', next)}
            />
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
