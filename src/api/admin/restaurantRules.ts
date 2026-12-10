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
