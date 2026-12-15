import { useState, type ChangeEvent, type FormEvent } from 'react'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import { ApiError } from '../../api/client'
import {
  MAX_BUBBLES,
  WEEKDAYS,
  closesOvernight,
  defaultWeek,
  weeklyHoursError,
  type WeekDayHours,
} from '../../api/admin/restaurantRules'
import { Button, DemoNotice, Field, Icon, PageHeader, SectionCard } from '../../components/admin/ui'

// Mirrors the server limits so most mistakes are caught before the PUT.
const MAX_LENGTHS = [
  ['name', 'Tên nhà hàng', 150],
  ['hotline', 'Hotline', 30],
  ['address', 'Địa chỉ', 255],
  ['description', 'Mô tả ngắn', 255],
  ['email', 'Email liên hệ', 255],
] as const
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

function readBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = String(reader.result)
      resolve(result.slice(result.indexOf(',') + 1))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

function imageError(reason: unknown) {
  if (reason instanceof ApiError) {
    if (reason.status === 400) return 'Ảnh không hợp lệ. Chỉ nhận PNG, JPG hoặc WebP tối đa 5 MB.'
    if (reason.status === 503) return 'Máy chủ chưa cấu hình lưu trữ ảnh.'
    if (reason.status === 502) return 'Không tải được ảnh lên, vui lòng thử lại.'
    if (reason.status === 401 || reason.status === 403) return 'Bạn không có quyền cập nhật ảnh.'
    if (reason.status === 0) return 'Không kết nối được máy chủ hoặc tải ảnh quá lâu.'
  }
  return reason instanceof Error ? reason.message : 'Không cập nhật được ảnh.'
}

/** Busy, error and status state shared by every image control on this page. */
function useImageAction() {
  const { execute } = useAdminData()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const run = async (action: () => Promise<void>, done: string) => {
    setBusy(true)
    setError('')
    setStatus('')
    try {
      await action()
      setStatus(done)
    } catch (reason) {
      setError(imageError(reason))
    } finally {
      setBusy(false)
    }
  }
  const upload = (
    event: ChangeEvent<HTMLInputElement>,
    kind: 'logo' | 'cover' | 'bubble',
    done: string,
  ) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setStatus('')
    if (!IMAGE_TYPES.includes(file.type)) {
      setError('Chỉ nhận ảnh PNG, JPG hoặc WebP.')
      return
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError('Ảnh tối đa 5 MB.')
      return
    }
    void run(
      async () =>
        execute({
          type: 'restaurant.image.upload',
          kind,
          contentType: file.type,
          data: await readBase64(file),
        }),
      done,
    )
  }
  return { execute, busy, error, status, run, upload }
}

function ImageMessage({ error, status }: { error: string; status: string }) {
  if (error)
    return (
      <small className="a-field-error" role="alert">
        {error}
      </small>
    )
  return status ? <small role="status">{status}</small> : null
}

function UploadField({ kind, label, url }: { kind: 'logo' | 'cover'; label: string; url: string }) {
  const { execute, busy, error, status, run, upload } = useImageAction()
  const name = kind === 'logo' ? 'logo' : 'ảnh bìa'
  const remove = () =>
    void run(() => execute({ type: 'restaurant.image.remove', kind }), `Đã gỡ ${name}.`)
  return (
    <div className="a-upload">
      <div className="a-upload-preview">
        {url ? <img src={url} alt={label} /> : <Icon name="board" size={22} />}
      </div>
      <div>
        <strong>{label}</strong>
        <p>PNG, JPG hoặc WebP · tối đa 5 MB</p>
        <label className="a-button a-button--secondary">
          {busy ? 'Đang tải…' : url ? 'Đổi ảnh' : 'Chọn ảnh'}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={busy}
            onChange={(event) => upload(event, kind, `Đã cập nhật ${name}.`)}
          />
        </label>
        {url && (
          <Button tone="quiet" disabled={busy} onClick={remove}>
            Gỡ ảnh
          </Button>
        )}
        <ImageMessage error={error} status={status} />
      </div>
    </div>
  )
}

/** Images that float in the guest site footer; none configured means the logo is used. */
/** The 7-day opening-hours table; an empty week means no hours are configured yet. */
function WeeklyHours({
  days,
  onChange,
}: {
  days: WeekDayHours[]
  onChange: (days: WeekDayHours[]) => void
}) {
  if (!days.length)
    return (
      <div className="a-hours-empty">
        <p>Chưa cài giờ mở cửa: khách và lễ tân đặt bàn được vào bất kỳ giờ nào.</p>
        <Button icon="clock" type="button" onClick={() => onChange(defaultWeek())}>
          Cài giờ mở cửa
        </Button>
      </div>
    )
  const edit = (index: number, patch: Partial<WeekDayHours>) =>
    onChange(days.map((day, i) => (i === index ? { ...day, ...patch } : day)))
  const copyFirst = () => {
    const first = days[0]
    onChange(
      days.map((day) => ({
        ...day,
        open: first.open,
        openTime: first.openTime,
        closeTime: first.closeTime,
      })),
    )
  }
  return (
    <div className="a-hours">
      {days.map((day, index) => {
        const name = WEEKDAYS[day.dayOfWeek - 1]
        return (
          <div className="a-hours-row" key={day.dayOfWeek}>
            <strong>{name}</strong>
            <label className="a-switch" title={day.open ? 'Mở cửa' : 'Nghỉ'}>
              <input
                type="checkbox"
                aria-label={`${name} mở cửa`}
                checked={day.open}
                onChange={(event) =>
                  edit(index, {
                    open: event.target.checked,
                    openTime: day.openTime || '10:00',
                    closeTime: day.closeTime || '22:00',
                  })
                }
              />
              <span aria-hidden="true" />
            </label>
            {day.open ? (
              <div className="a-hours-times">
                <input
                  className="a-input"
                  type="time"
                  aria-label={`${name} giờ mở`}
                  value={day.openTime}
                  onChange={(event) => edit(index, { openTime: event.target.value })}
                />
                <span aria-hidden="true">–</span>
                <input
                  className="a-input"
                  type="time"
                  aria-label={`${name} giờ đóng`}
                  value={day.closeTime === '24:00' ? '00:00' : day.closeTime}
                  onChange={(event) => edit(index, { closeTime: event.target.value })}
                />
                {closesOvernight(day) && <small>đóng sau nửa đêm</small>}
              </div>
            ) : (
              <span className="a-hours-off">Nghỉ cả ngày</span>
            )}
          </div>
        )
      })}
      <div className="a-hours-actions">
        <Button type="button" icon="copy" onClick={copyFirst}>
          Dùng giờ Thứ Hai cho cả tuần
        </Button>
        <small>
          Giờ đến muộn nhất là giờ đóng trừ 2 tiếng. Giờ đóng sớm hơn giờ mở nghĩa là đóng sau nửa
          đêm.
        </small>
      </div>
    </div>
  )
}

function BubbleImages({ urls }: { urls: string[] }) {
  const { execute, busy, error, status, run, upload } = useImageAction()
  const full = urls.length >= MAX_BUBBLES
  const remove = (index: number) =>
    void run(() => execute({ type: 'restaurant.bubble.remove', index }), 'Đã gỡ ảnh bong bóng.')
  return (
    <div className="a-bubbles">
      <p>
        Các hình tròn rơi ở chân trang web khách. Tối đa {MAX_BUBBLES} ảnh; ảnh vuông có nền trong
        suốt hiển thị đẹp nhất. Chưa có ảnh nào thì trang khách dùng logo nhà hàng.
      </p>
      <ul className="a-bubble-list">
        {urls.map((url, index) => (
          <li key={`${index}-${url}`}>
            <img src={url} alt={`Ảnh bong bóng ${index + 1}`} />
            <Button tone="quiet" disabled={busy} onClick={() => remove(index)}>
              Gỡ
            </Button>
          </li>
        ))}
      </ul>
      <label className={`a-button a-button--secondary${full ? ' is-disabled' : ''}`}>
        {busy ? 'Đang tải…' : full ? `Đã đủ ${MAX_BUBBLES} ảnh` : 'Thêm ảnh bong bóng'}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={busy || full}
          onChange={(event) => upload(event, 'bubble', 'Đã thêm ảnh bong bóng.')}
        />
      </label>
      <ImageMessage error={error} status={status} />
    </div>
  )
}

export default function AdminRestaurantPage() {
  const { data, execute } = useAdminData()
  const source = data?.restaurant
  const [form, setForm] = useState(() =>
    source ? { ...source, weeklyHours: source.weeklyHours ?? [] } : source,
  )
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  if (!form || !source) return null
  const change = (
    key: Exclude<keyof typeof form, 'bubbleImageUrls' | 'weeklyHours'>,
    value: string,
  ) => {
    setForm((current) => (current ? { ...current, [key]: value } : current))
    setMessage('')
    setError('')
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setMessage('')
    setError('')
    if (form.name.trim().length < 2) {
      setError('Tên nhà hàng cần ít nhất 2 ký tự.')
      return
    }
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) {
      setError('Email liên hệ chưa đúng định dạng.')
      return
    }
    for (const key of ['facebook', 'instagram', 'tiktok'] as const) {
      if (form[key] && !/^https:\/\//.test(form[key])) {
        setError(`${key} cần URL bắt đầu bằng https://.`)
        return
      }
    }
    const weeklyHours = form.weeklyHours ?? []
    const hoursError = weeklyHours.length ? weeklyHoursError(weeklyHours) : ''
    if (hoursError) {
      setError(hoursError)
      return
    }
    for (const [key, label, max] of MAX_LENGTHS) {
      if (form[key].length > max) {
        setError(`${label} tối đa ${max} ký tự.`)
        return
      }
    }
    try {
      // Without a week the server keeps the old opening-hours text as it is.
      await execute({
        type: 'restaurant.update',
        restaurant: { ...form, weeklyHours: weeklyHours.length ? weeklyHours : undefined },
      })
      setMessage('Đã lưu thông tin nhà hàng.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không lưu được thông tin.')
    }
  }
  return (
    <>
      <PageHeader
        title="Thông tin nhà hàng"
        description="Quản lý hồ sơ hiển thị và các kênh liên hệ cơ bản."
        actions={
          <>
            <Button
              onClick={() => {
                setForm({ ...source, weeklyHours: source.weeklyHours ?? [] })
                setMessage('')
                setError('')
              }}
            >
              Hủy thay đổi
            </Button>
            <Button tone="primary" type="submit" form="restaurant-form">
              Lưu thay đổi
            </Button>
          </>
        }
      />
      <DemoNotice>
        Ảnh được lưu ngay khi tải lên. Các thông tin khác lưu bằng nút Lưu thay đổi.
      </DemoNotice>
      <form id="restaurant-form" className="a-settings-stack" onSubmit={submit} noValidate>
        <SectionCard
          icon="utensils"
          title="Thông tin cơ bản"
          description="Nội dung nhận diện nhà hàng trên các kênh được hỗ trợ."
        >
          <div className="a-form-grid">
            <Field label="Tên nhà hàng">
              <input
                className="a-input"
                value={form.name}
                onChange={(event) => change('name', event.target.value)}
              />
            </Field>
            <Field label="Email liên hệ">
              <input
                className="a-input"
                type="email"
                value={form.email}
                onChange={(event) => change('email', event.target.value)}
                placeholder="Để trống khi chưa cấu hình"
              />
            </Field>
            <Field label="Mô tả ngắn">
              <textarea
                className="a-input"
                rows={3}
                value={form.description}
                onChange={(event) => change('description', event.target.value)}
              />
            </Field>
            <div className="a-form-pair">
              <Field label="Địa chỉ">
                <input
                  className="a-input"
                  value={form.address}
                  onChange={(event) => change('address', event.target.value)}
                />
              </Field>
              <Field label="Hotline">
                <input
                  className="a-input"
                  value={form.hotline}
                  onChange={(event) => change('hotline', event.target.value)}
                  placeholder="Để trống khi chưa cấu hình"
                />
              </Field>
            </div>
          </div>
        </SectionCard>
        <SectionCard
          icon="clock"
          title="Giờ mở cửa"
          description="Theo từng ngày trong tuần. Trang đặt bàn của khách và lễ tân chỉ nhận giờ trong khung này."
        >
          <WeeklyHours
            days={form.weeklyHours ?? []}
            onChange={(weeklyHours) => {
              setForm((current) => (current ? { ...current, weeklyHours } : current))
              setMessage('')
              setError('')
            }}
          />
        </SectionCard>
        <SectionCard icon="board" title="Hình ảnh" description="PNG, JPG hoặc WebP, tối đa 5 MB.">
          <div className="a-upload-grid">
            <UploadField kind="logo" label="Logo nhà hàng" url={source.logoUrl} />
            <UploadField kind="cover" label="Ảnh bìa" url={source.coverUrl} />
          </div>
        </SectionCard>
        <SectionCard
          icon="board"
          title="Ảnh bong bóng chân trang"
          description="Lưu ngay khi tải lên, hiển thị ở trang khách."
        >
          <BubbleImages urls={source.bubbleImageUrls ?? []} />
        </SectionCard>
        <SectionCard
          icon="users"
          title="Mạng xã hội"
          description="Chỉ thêm URL chính thức; có thể để trống."
        >
          <div className="a-form-three">
            <Field label="Facebook">
              <input
                className="a-input"
                type="url"
                value={form.facebook}
                onChange={(event) => change('facebook', event.target.value)}
                placeholder="https://"
              />
            </Field>
            <Field label="Instagram">
              <input
                className="a-input"
                type="url"
                value={form.instagram}
                onChange={(event) => change('instagram', event.target.value)}
                placeholder="https://"
              />
            </Field>
            <Field label="TikTok">
              <input
                className="a-input"
                type="url"
                value={form.tiktok}
                onChange={(event) => change('tiktok', event.target.value)}
                placeholder="https://"
              />
            </Field>
          </div>
        </SectionCard>
        {error && (
          <p className="a-form-error a-form-message" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="a-inline-warning a-form-message" role="status">
            {message}
          </p>
        )}
      </form>
    </>
  )
}
