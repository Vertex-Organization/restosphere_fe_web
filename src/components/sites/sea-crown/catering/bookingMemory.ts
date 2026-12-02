const KEY = 'restosphere.myBookings'
const MAX = 10

export interface RememberedBooking {
  code: string
  phone: string
  startsAt: string
  durationMinutes: number
}

const digits = (phone: string) => phone.replace(/\D/g, '').replace(/^84/, '0')

/** Minutes since 1970-01-01 of an instant read on the restaurant's wall clock. */
function localMinutes(iso: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  return wallMinutes(
    `${get('year')}-${get('month')}-${get('day')}`,
    `${get('hour')}:${get('minute')}`,
  )
}

const wallMinutes = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`) / 60_000

/** Bookings made from this tab, so a duplicate warning can name the guest's own code. */
export function rememberBooking(booking: RememberedBooking) {
  try {
    const kept = recalledBookings().filter((b) => b.code !== booking.code)
    sessionStorage.setItem(KEY, JSON.stringify([booking, ...kept].slice(0, MAX)))
  } catch {
    // Storage may be blocked; the warning then only gives the time of the other booking.
  }
}

function recalledBookings(): RememberedBooking[] {
  try {
    const value = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as RememberedBooking[]
    return Array.isArray(value) ? value.filter((b) => b && b.code && b.phone && b.startsAt) : []
  } catch {
    return []
  }
}

/** The booking made from this tab on the same phone whose time overlaps the requested slot. */
export function overlappingBooking(
  phone: string,
  date: string,
  time: string,
  durationMinutes: number,
  timeZone: string,
) {
  const start = wallMinutes(date, time)
  const end = start + durationMinutes
  return recalledBookings().find((b) => {
    const from = localMinutes(b.startsAt, timeZone)
    return digits(b.phone) === digits(phone) && from < end && from + b.durationMinutes > start
  })
}
