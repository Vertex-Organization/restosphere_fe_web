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
