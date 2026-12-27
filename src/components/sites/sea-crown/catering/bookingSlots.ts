export const SLOT_STEP_MINUTES = 30
// Used only when the admin opening-hours text cannot be read; keeps the former 10:00–21:30 grid.
const FALLBACK_HOURS = { open: 10 * 60, close: 23 * 60 + 30 }
const LUNCH_ENDS = 15 * 60

/** One weekday of the admin's opening hours from /reservations/settings (ISO dayOfWeek, Monday 1). */
export interface WeekdayHours {
  dayOfWeek: number
  open: boolean
  openMinutes?: number | null
  /** Past 1440 when the day closes after midnight. */
  closeMinutes?: number | null
}

export type DayHours = { open: number; close: number } | 'closed' | undefined

/** ISO weekday (Monday 1 … Sunday 7) of a yyyy-MM-dd date. */
export function isoWeekday(date: string) {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  return day === 0 ? 7 : day
}

function weekdayHours(isoDay: number, weekly?: WeekdayHours[] | null): DayHours {
  const day = weekly?.find((d) => d.dayOfWeek === isoDay)
  if (!day) return undefined
  if (!day.open || day.openMinutes == null || day.closeMinutes == null) return 'closed'
  return { open: day.openMinutes, close: day.closeMinutes }
}

/**
 * The shift that opens on `date`: its window, 'closed' on a weekly day off, or undefined when the
 * server sends no per-day hours (then the single openMinutes/closeMinutes apply).
 */
export function hoursOn(
  date: string,
  settings?: { weeklyHours?: WeekdayHours[] | null } | null,
): DayHours {
  if (!Number.isFinite(Date.parse(`${date}T00:00:00Z`))) return undefined
  return weekdayHours(isoWeekday(date), settings?.weeklyHours)
}

export interface Slot {
  /** HH:mm on the wall clock. */
  time: string
  /** Minutes from the opening day's midnight; past 1440 for an overnight close. */
  minutes: number
}

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** Every 30 minutes from opening; the last slot leaves `duration` minutes before closing. */
export function bookingSlots(
  open: number | undefined,
  close: number | undefined,
  duration: number,
) {
  const hours = open == null || close == null ? FALLBACK_HOURS : { open, close }
  const first = Math.ceil(hours.open / SLOT_STEP_MINUTES) * SLOT_STEP_MINUTES
  const slots: Slot[] = []
  for (let m = first; m + duration <= hours.close; m += SLOT_STEP_MINUTES)
    slots.push({ time: hhmm(m), minutes: m })
  return slots
}

export function slotDate(date: string, slot: Slot) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + Math.floor(slot.minutes / 1440) * 86_400_000)
    .toISOString()
    .slice(0, 10)
}

export function isBookableSlot(
  date: string,
  slot: Slot,
  settings?: {
    lastBookableDate?: string
    closedDays?: { startDate: string; endDate: string }[]
  } | null,
) {
  if (!Number.isFinite(Date.parse(`${date}T00:00:00Z`))) return false
  const day = slotDate(date, slot)
  return (
    (!settings?.lastBookableDate || day <= settings.lastBookableDate) &&
    !settings?.closedDays?.some((closed) => closed.startDate <= day && day <= closed.endDate)
  )
}

export const isLunch = (slot: Slot) => slot.minutes < LUNCH_ENDS

/** "10:00 – 14:30" for the slots shown in one session. */
export const sessionRange = (slots: Slot[]) =>
  slots.length ? `${slots[0].time} – ${slots[slots.length - 1].time}` : ''

/** How long reception has to answer a new booking request while the restaurant is open. */
export const REPLY_MINUTES = 30

const localDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * When the guest can expect the restaurant's email about a request sent at `now`: within
 * REPLY_MINUTES while reception is on shift, otherwise REPLY_MINUTES after the next opening
 * (skipping closed days). Times are the browser's wall clock, like the rest of the booking form.
 */
export function replyBy(
  now: Date,
  open: number | undefined,
  close: number | undefined,
  closedDays: { startDate: string; endDate: string }[] = [],
  weekly?: WeekdayHours[] | null,
): { soon: true } | { soon: false; at: Date } {
  const fallback = open == null || close == null ? FALLBACK_HOURS : { open, close }
  const minute = now.getHours() * 60 + now.getMinutes()
  const isClosed = (day: Date) => {
    const key = localDay(day)
    return closedDays.some((c) => c.startDate <= key && key <= c.endDate)
  }
  // The shift that opens on this day, null when the restaurant does not open that day.
  const shiftOf = (day: Date) => {
    if (isClosed(day)) return null
    const hours = weekdayHours(day.getDay() === 0 ? 7 : day.getDay(), weekly)
    return hours === 'closed' ? null : (hours ?? fallback)
  }
  const dayAt = (ahead: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead)
  const today = shiftOf(now)
  const lastNight = shiftOf(dayAt(-1))
  // Still within today's shift, or in the part of last night's shift that runs past midnight.
  const inShift =
    (!!today && minute >= today.open && minute + REPLY_MINUTES <= today.close) ||
    (!!lastNight && minute + 1440 + REPLY_MINUTES <= lastNight.close)
  if (inShift) return { soon: true }
  for (let ahead = 0; ahead < 60; ahead++) {
    const day = dayAt(ahead)
    const shift = shiftOf(day)
    if (!shift || (ahead === 0 && minute >= shift.open)) continue
    day.setMinutes(shift.open + REPLY_MINUTES)
    return { soon: false, at: day }
  }
  return { soon: true }
}
