import type { ClosedDay, ReservationRules } from './types'

export type RuleField = keyof ReservationRules
export type RuleForm = Record<RuleField, string>
export type FieldErrors<K extends string> = Partial<Record<K, string>>

export const DEFAULT_TIME_ZONE = 'Asia/Ho_Chi_Minh'

export const RULE_LIMITS: Record<RuleField, { min: number; max: number; fallback: number }> = {
  bookingWindowDays: { min: 1, max: 365, fallback: 365 },
  depositRatePercent: { min: 0, max: 100, fallback: 50 },
  groupGuestThreshold: { min: 2, max: 200, fallback: 20 },
  groupDepositAmount: { min: 0, max: 50_000_000, fallback: 0 },
}

export const RULE_FIELDS = Object.keys(RULE_LIMITS) as RuleField[]

const vnd = new Intl.NumberFormat('vi-VN')
const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/

const inRange = (field: RuleField, value: unknown): value is number =>
  Number.isInteger(value) &&
  (value as number) >= RULE_LIMITS[field].min &&
  (value as number) <= RULE_LIMITS[field].max

export function rulesToForm(rules?: Partial<ReservationRules> | null): RuleForm {
  const form = {} as RuleForm
  for (const field of RULE_FIELDS) {
    const value = rules?.[field]
    form[field] = String(inRange(field, value) ? value : RULE_LIMITS[field].fallback)
  }
  return form
}

export function validateReservationRules(form: RuleForm): {
  rules?: ReservationRules
  errors: FieldErrors<RuleField>
} {
  const rules = {} as ReservationRules
  const errors: FieldErrors<RuleField> = {}
  for (const field of RULE_FIELDS) {
    const text = form[field].trim()
    const value = /^\d+$/.test(text) ? Number(text) : NaN
    if (inRange(field, value)) rules[field] = value
    else {
      const { min, max } = RULE_LIMITS[field]
      errors[field] = `Nhập số nguyên từ ${vnd.format(min)} đến ${vnd.format(max)}.`
    }
  }
  return Object.keys(errors).length ? { errors } : { rules, errors }
}

export function groupDepositHint(value: string) {
  const text = value.trim()
  if (!/^\d+$/.test(text)) return '—'
  const amount = Number(text)
  return amount === 0 ? 'Tắt cọc đoàn' : `${vnd.format(amount)} ₫`
}

export function apiFieldErrors<K extends string>(
  error: { errors?: Record<string, string>; field?: string; detail?: string },
  fields: readonly K[],
): FieldErrors<K> {
  const result: FieldErrors<K> = {}
  for (const field of fields) {
    const message = error.errors?.[field]
    if (typeof message === 'string' && message) result[field] = message
  }
  const field = fields.find((key) => key === error.field)
  if (field && error.detail && !result[field]) result[field] = error.detail
  return result
}

export function todayIn(timeZone: string, now: number) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timeZone || DEFAULT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(now))
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function validateClosedDay(day: string, today: string) {
  if (!DAY_KEY.test(day)) return 'Chọn ngày nghỉ.'
  if (day < today) return 'Không thể khai báo ngày nghỉ trong quá khứ.'
  return undefined
}

export function upcomingClosedDays(days: readonly ClosedDay[], today: string) {
  return days.filter((item) => item.day >= today).sort((a, b) => a.day.localeCompare(b.day))
}
