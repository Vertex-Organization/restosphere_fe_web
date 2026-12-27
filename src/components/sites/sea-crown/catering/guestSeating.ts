export const MIN_BOOKING_GUESTS = 1
export const MAX_BOOKING_GUESTS = 30
export const GUESTS_PER_PREVIEW_TABLE = 10

export function normalizeGuestCount(value: number) {
  if (!Number.isFinite(value)) return MIN_BOOKING_GUESTS
  return Math.min(MAX_BOOKING_GUESTS, Math.max(MIN_BOOKING_GUESTS, Math.round(value)))
}

/** Illustration only: reception assigns real tables after checking availability. */
export function previewTableGuests(value: number): number[] {
  const guests = normalizeGuestCount(value)
  const count = Math.ceil(guests / GUESTS_PER_PREVIEW_TABLE)
  const perTable = Math.floor(guests / count)
  return Array.from({ length: count }, (_, index) => perTable + (index < guests % count ? 1 : 0))
}
