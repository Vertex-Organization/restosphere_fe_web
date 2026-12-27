// Same rules as AdminRestaurantServiceImpl, so mistakes show before the PUT.

/** Footer bubble images the guest site shows; the server refuses a 7th. */
export const MAX_BUBBLES = 6

export const OPENING_HOURS_HINT =
  'Giờ mở cửa phải có dạng giờ mở - giờ đóng, ví dụ 10:00 - 22:00 (đóng qua đêm ghi 18:00 - 02:00).'

const HOURS = /(\d{1,2})[:h](\d{2})\s*[-–]\s*(\d{1,2})[:h](\d{2})/

/**
 * The booking rules read the first "HH:mm - HH:mm" range of this text; without one they
 * silently stop limiting booking times. Empty means "not configured" and is allowed.
 */
export function openingHoursError(text: string) {
  const value = text.trim()
  if (!value) return ''
  const match = HOURS.exec(value)
  if (!match) return OPENING_HOURS_HINT
  const [openHour, openMinute, closeHour, closeMinute] = match.slice(1).map(Number)
  const valid =
    openHour < 24 &&
    closeHour <= 24 &&
    openMinute < 60 &&
    closeMinute < 60 &&
    !(closeHour === 24 && closeMinute > 0)
  return valid ? '' : OPENING_HOURS_HINT
}

/** Weekday names, Monday first, matching ISO dayOfWeek 1..7. */
export const WEEKDAYS = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']

/** One sitting is 120 minutes, so a shorter open day could take no booking. */
export const MIN_OPEN_MINUTES = 120

export interface WeekDayHours {
  dayOfWeek: number
  open: boolean
  openTime: string
  closeTime: string
}

/** Every day open 10:00 – 22:00: the starting point when the admin first sets the table. */
export function defaultWeek(): WeekDayHours[] {
  return WEEKDAYS.map((_, i) => ({
    dayOfWeek: i + 1,
    open: true,
    openTime: '10:00',
    closeTime: '22:00',
  }))
}

const TIME = /^(\d{2}):(\d{2})$/

/** Minutes from midnight for "HH:mm" (24:00 allowed); null when unreadable. */
export function timeMinutes(text: string) {
  const match = TIME.exec(text.trim())
  if (!match) return null
  const [hour, minute] = [Number(match[1]), Number(match[2])]
  if (minute >= 60 || hour > 24 || (hour === 24 && minute > 0)) return null
  return hour * 60 + minute
}

/** Same checks as OpeningHours.fromRequest on the server; '' when the week can be saved. */
export function weeklyHoursError(days: WeekDayHours[]) {
  if (days.length !== 7) return 'Giờ mở cửa phải có đủ 7 ngày trong tuần.'
  for (const day of days) {
    if (!day.open) continue
    const name = WEEKDAYS[day.dayOfWeek - 1]
    const open = timeMinutes(day.openTime)
    const close = timeMinutes(day.closeTime)
    if (open == null || close == null || open >= 1440)
      return `${name}: giờ mở và giờ đóng phải có dạng HH:mm, ví dụ 10:00.`
    const end = close <= open ? close + 1440 : close
    if (end - open < MIN_OPEN_MINUTES)
      return `${name}: cần mở cửa ít nhất ${MIN_OPEN_MINUTES / 60} giờ để nhận được một lượt khách.`
  }
  if (!days.some((day) => day.open)) return 'Nhà hàng phải mở cửa ít nhất một ngày trong tuần.'
  return ''
}

/** True when the day closes after midnight (close at or before open). */
export function closesOvernight(day: WeekDayHours) {
  const open = timeMinutes(day.openTime)
  const close = timeMinutes(day.closeTime)
  return day.open && open != null && close != null && close <= open
}
