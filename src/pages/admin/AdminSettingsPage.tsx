import { useState } from 'react'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import { ApiError } from '../../api/client'
import type { AdminCommand, ClosedDay, ReservationRules } from '../../api/admin/types'
import {
  RULE_FIELDS,
  RULE_LIMITS,
  apiFieldErrors,
  groupDepositHint,
  rulesToForm,
  validateReservationRules,
  type FieldErrors,
  type RuleField,
} from '../../api/admin/reservationRules'
import { SelectMenu } from '../../components/shared/SelectMenu'
import { Button, DataTable, PageHeader, SectionCard } from '../../components/admin/ui'
import { DiscountLimitsCard } from './DiscountLimitsCard'
import { OpeningHoursCard } from './WeeklyHours'
import {
  BANK_FIELDS,
  bankError,
  earlyCheckInError,
  preorderLeadError,
  trimBank,
} from '../../api/admin/settingsRules'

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
      title="Cọc đặt bàn"
      description="Tiền cọc là số lớn hơn giữa (tạm tính món đặt trước × tỷ lệ cọc) và tiền cọc đoàn khi đủ số khách."
      action={
        <Button tone="primary" disabled={saving} onClick={save}>
          Lưu
        </Button>
      }
    >
      {RULE_FIELDS.filter((field) => field !== 'bookingWindowDays').map((field) => (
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
      description="Không nhận đặt bàn ở mọi kênh (web, điện thoại, tại quầy) vào các ngày này, kể cả khi đang bật nhận đặt bàn trực tuyến."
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

type SettingsTab = 'booking' | 'hours' | 'billing' | 'closed' | 'general'

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'booking', label: 'Đặt bàn' },
  { id: 'hours', label: 'Giờ mở cửa' },
  { id: 'billing', label: 'Cọc & hóa đơn' },
  { id: 'closed', label: 'Ngày nghỉ' },
  { id: 'general', label: 'Chung' },
]

export default function AdminSettingsPage() {
  const { data, execute } = useAdminData()
  const source = data?.settings
  const [settings, setSettings] = useState(() => source)
  const [message, setMessage] = useState('')
  const [tab, setTab] = useState<SettingsTab>('booking')
  if (!settings || !source) return null
  const update = <K extends keyof typeof settings>(key: K, value: (typeof settings)[K]) => {
    setSettings((current) => (current ? { ...current, [key]: value } : current))
    setMessage('')
  }
  const save = async () => {
    if (settings.tableHoldMinutes < 5 || settings.tableHoldMinutes > 60)
      return setMessage('Thời gian nhả bàn từ 5 đến 60 phút.')
    if (settings.noShowMinutes < 5 || settings.noShowMinutes > 120)
      return setMessage('Thời gian chờ khách không đến từ 5 đến 120 phút.')
    if (settings.tableHoldMinutes >= settings.noShowMinutes)
      return setMessage('Thời gian nhả bàn phải nhỏ hơn thời gian chờ khách không đến.')
    if (settings.bufferMinutes < 0 || settings.bufferMinutes > 60)
      return setMessage('Thời gian đệm từ 0 đến 60 phút.')
    if (
      !Number.isInteger(settings.bookingWindowDays) ||
      settings.bookingWindowDays < 1 ||
      settings.bookingWindowDays > 365
    )
      return setMessage('Số ngày được đặt trước là số nguyên từ 1 đến 365.')
    const leadMessage = preorderLeadError(settings.preorderLeadMinutes)
    if (leadMessage) return setMessage(leadMessage)
    const earlyMessage = earlyCheckInError(settings.earlyCheckInMinutes)
    if (earlyMessage) return setMessage(earlyMessage)
    const bankMessage = bankError(settings.billing)
    if (bankMessage) return setMessage(bankMessage)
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
    try {
      await execute({
        type: 'settings.update',
        settings: { ...settings, billing: trimBank(settings.billing) },
      })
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
  const showSave = tab !== 'closed' && tab !== 'hours'
  return (
    <>
      <PageHeader
        title="Cài đặt"
        description="Giờ mở cửa, quy tắc đặt bàn, cọc, phí hóa đơn và ngày nghỉ của nhà hàng."
        actions={
          showSave && (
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
          )
        }
      />
      <div className="a-tabs" role="tablist" aria-label="Nhóm cài đặt">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setTab(item.id)
              setMessage('')
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="a-settings-stack">
        {tab === 'booking' && (
          <SectionCard
            icon="clipboard"
            title="Đặt bàn"
            description="Áp dụng cho khách đặt qua web, điện thoại và lễ tân đặt tại quầy."
          >
            <div className="a-setting-row">
              <div>
                <h3>Nhận đặt bàn trực tuyến</h3>
                <p>Tắt khi không muốn nhận thêm yêu cầu đặt bàn từ khách trên web.</p>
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
                <h3>Nhả bàn khi khách chưa đến (phút)</h3>
                <p>
                  Quá giờ hẹn số phút này mà khách chưa đến, bàn được nhả cho khách khác. Từ 5 đến
                  60, nhỏ hơn thời gian chờ khách không đến.
                </p>
              </div>
              <label className="a-compact-field">
                <span className="a-sr-only">Thời gian giữ bàn</span>
                <input
                  className="a-input"
                  type="number"
                  min={5}
                  max={60}
                  value={settings.tableHoldMinutes}
                  onChange={(event) => update('tableHoldMinutes', Number(event.target.value))}
                />
              </label>
            </div>
            <div className="a-setting-row">
              <div>
                <h3>Chờ khách trễ (phút)</h3>
                <p>Quá số phút này lễ tân mới được đánh dấu khách không đến. Từ 5 đến 120.</p>
              </div>
              <label className="a-compact-field">
                <span className="a-sr-only">Số phút chờ khách không đến</span>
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
                <h3>Thời gian đệm giữa hai lượt đặt (phút)</h3>
                <p>Khoảng nghỉ tối thiểu khi xếp hoặc đổi bàn để tránh trùng giờ. Từ 0 đến 60.</p>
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
                <p>Ví dụ 7 ngày: hôm nay 26/11 thì khách đặt được đến hết 03/12.</p>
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
            <div className="a-setting-row">
              <div>
                <h3>Bếp làm món đặt trước (phút)</h3>
                <p>
                  Bếp bắt đầu làm món khách đặt trước sớm hơn giờ hẹn số phút này. Từ 10 đến 180.
                </p>
              </div>
              <label className="a-compact-field">
                <span className="a-sr-only">Số phút bếp làm món đặt trước</span>
                <input
                  className="a-input"
                  type="number"
                  min={10}
                  max={180}
                  step={1}
                  value={settings.preorderLeadMinutes}
                  onChange={(event) => update('preorderLeadMinutes', Number(event.target.value))}
                />
              </label>
            </div>
            <div className="a-setting-row">
              <div>
                <h3>Đón khách sớm (phút)</h3>
                <p>Lễ tân được nhận khách sớm hơn giờ hẹn tối đa số phút này. Từ 0 đến 180.</p>
              </div>
              <label className="a-compact-field">
                <span className="a-sr-only">Số phút được đón khách sớm</span>
                <input
                  className="a-input"
                  type="number"
                  min={0}
                  max={180}
                  step={1}
                  value={settings.earlyCheckInMinutes}
                  onChange={(event) => update('earlyCheckInMinutes', Number(event.target.value))}
                />
              </label>
            </div>
          </SectionCard>
        )}
        {tab === 'billing' && (
          <>
            {data?.reservationRules && (
              <ReservationRulesCard
                key={JSON.stringify(data.reservationRules)}
                source={data.reservationRules}
              />
            )}
            <DiscountLimitsCard />
            <SectionCard
              icon="cash"
              title="Hóa đơn"
              description="Thu ngân tính phí dịch vụ và VAT theo các tỷ lệ này. Bấm “Lưu cài đặt” để áp dụng."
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
                    update('billing', {
                      ...settings.billing,
                      vatPercent: Number(event.target.value),
                    })
                  }
                />
              </div>
            </SectionCard>
            <SectionCard
              icon="cash"
              title="Chuyển khoản VietQR"
              description="Thu ngân dùng tài khoản này để tạo mã QR chuyển khoản. Để trống số tài khoản nếu không nhận chuyển khoản. Bấm “Lưu cài đặt” để áp dụng."
            >
              {BANK_FIELDS.map((field) => (
                <div className="a-setting-row" key={field.key}>
                  <div>
                    <h3>{field.label}</h3>
                    <p>{field.hint}</p>
                  </div>
                  <input
                    className="a-input"
                    inputMode={field.numeric ? 'numeric' : undefined}
                    maxLength={field.max}
                    aria-label={field.label}
                    value={settings.billing[field.key] ?? ''}
                    onChange={(event) =>
                      update('billing', { ...settings.billing, [field.key]: event.target.value })
                    }
                  />
                </div>
              ))}
            </SectionCard>
          </>
        )}
        {tab === 'hours' && (
          <OpeningHoursCard key={JSON.stringify(data?.restaurant?.weeklyHours ?? [])} />
        )}
        {tab === 'closed' && data?.closedDays && (
          <ClosedDaysCard
            source={data.closedDays}
            timezone={source.timezone}
            bookingWindowDays={source.bookingWindowDays}
          />
        )}
        {tab === 'general' && (
          <SectionCard
            icon="edit"
            title="Chung"
            description="Định dạng thời gian, tiền tệ và email gửi khách."
          >
            <div className="a-setting-row">
              <div>
                <h3>Múi giờ</h3>
                <p>Dùng để hiển thị giờ trong toàn hệ thống.</p>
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
              </div>
              <SelectMenu
                value={settings.currency}
                options={[{ value: 'VND', label: 'VND' }]}
                buttonLabel="Đơn vị tiền tệ"
                listLabel="Đơn vị tiền tệ"
                onChange={(next) => update('currency', next)}
              />
            </div>
            <div className="a-setting-row">
              <div>
                <h3>Gửi email cho khách</h3>
                <p>Gửi email xác nhận, nhắc lịch và hủy đặt bàn cho khách có địa chỉ email.</p>
              </div>
              <label className="a-switch">
                <input
                  type="checkbox"
                  aria-label="Gửi email cho khách"
                  checked={settings.emailNotifications}
                  onChange={(event) => update('emailNotifications', event.target.checked)}
                />
                <span aria-hidden="true" />
              </label>
            </div>
          </SectionCard>
        )}
        {message && showSave && (
          <p className="a-inline-warning a-form-message" role="status">
            {message}
          </p>
        )}
      </div>
    </>
  )
}
