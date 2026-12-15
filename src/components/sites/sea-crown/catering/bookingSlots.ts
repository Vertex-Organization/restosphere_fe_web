export const SLOT_STEP_MINUTES = 30
// Used only when the admin opening-hours text cannot be read; keeps the former 10:00–21:30 grid.
const FALLBACK_HOURS = { open: 10 * 60, close: 23 * 60 + 30 }
const LUNCH_ENDS = 15 * 60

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
): { soon: true } | { soon: false; at: Date } {
  const hours = open == null || close == null ? FALLBACK_HOURS : { open, close }
  const minute = now.getHours() * 60 + now.getMinutes()
  const isClosed = (day: Date) => {
    const key = localDay(day)
    return closedDays.some((c) => c.startDate <= key && key <= c.endDate)
  }
  // Still within today's shift, or in the part of last night's shift that runs past midnight.
  const inShift =
    (minute >= hours.open && minute + REPLY_MINUTES <= hours.close) ||
    minute + 1440 + REPLY_MINUTES <= hours.close
  if (inShift && !isClosed(now)) return { soon: true }
  for (let ahead = minute < hours.open ? 0 : 1; ahead < 60; ahead++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead)
    if (isClosed(day)) continue
    day.setMinutes(hours.open + REPLY_MINUTES)
    return { soon: false, at: day }
  }
  return { soon: true }
}
