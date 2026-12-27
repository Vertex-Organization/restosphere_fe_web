import { useState } from 'react'
import { useAdminData } from '../../hooks/admin/AdminDataProvider'
import {
  WEEKDAYS,
  closesOvernight,
  defaultWeek,
  weeklyHoursError,
  type WeekDayHours,
} from '../../api/admin/restaurantRules'
import { Button, SectionCard } from '../../components/admin/ui'

/** The 7-day opening-hours table; an empty week means no hours are configured yet. */
export function WeeklyHours({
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

/** Settings tab card: edits only the week and saves it with the rest of the restaurant profile. */
export function OpeningHoursCard() {
  const { data, execute } = useAdminData()
  const source = data?.restaurant
  const [days, setDays] = useState<WeekDayHours[]>(() => source?.weeklyHours ?? [])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  if (!source) return null
  const change = (next: WeekDayHours[]) => {
    setDays(next)
    setMessage('')
    setError('')
  }
  const save = async () => {
    const problem = weeklyHoursError(days)
    if (problem) return setError(problem)
    setSaving(true)
    try {
      await execute({ type: 'restaurant.update', restaurant: { ...source, weeklyHours: days } })
      setMessage('Đã lưu giờ mở cửa.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không lưu được giờ mở cửa.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <SectionCard
      icon="clock"
      title="Giờ mở cửa"
      description="Theo từng ngày trong tuần. Trang đặt bàn của khách và lễ tân chỉ nhận giờ trong khung này."
    >
      <WeeklyHours days={days} onChange={change} />
      {days.length > 0 && (
        <div className="a-hours-actions">
          <Button type="button" onClick={() => change(source.weeklyHours ?? [])} disabled={saving}>
            Hủy thay đổi
          </Button>
          <Button tone="primary" type="button" onClick={save} disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu giờ mở cửa'}
          </Button>
        </div>
      )}
      {(error || message) && (
        <p className="a-inline-warning a-form-message" role="status">
          {error || message}
        </p>
      )}
    </SectionCard>
  )
}
