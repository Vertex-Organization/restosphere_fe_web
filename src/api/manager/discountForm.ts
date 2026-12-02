import { addDays, businessDay, dayAt } from './dates'
import { ManagerError } from './rules'

export type DiscountMode = 'PERCENT' | 'AMOUNT'

export interface DiscountCode {
  id: string
  code: string
  mode: DiscountMode
  value: number
  minSubtotal: number
  maxDiscount: number | null
  startsAt: string | null
  endsAt: string | null
  usageLimit: number | null
  usedCount: number
  memberOnly: boolean
  active: boolean
}

export interface DiscountCodeInput {
  code: string
  mode: DiscountMode
  value: number
  minSubtotal: number
  maxDiscount: number | null
  startsAt: string
  endsAt: string
  usageLimit: number | null
  memberOnly: boolean
  active: boolean
}

const CODE_PATTERN = /^[A-Za-z0-9]{3,30}$/

export const describeDiscountValue = (code: Pick<DiscountCode, 'mode' | 'value'>) =>
  code.mode === 'PERCENT'
    ? `${code.value}%`
    : `${new Intl.NumberFormat('vi-VN').format(code.value)}đ`

const dayOf = (value: string | null) => (value ? businessDay(value) : '')

export const DEFAULT_VALID_DAYS = 30

export const formInitialOf = (code: DiscountCode | null) => ({
  code: code?.code ?? '',
  mode: code?.mode ?? 'PERCENT',
  value: code ? String(code.value) : '',
  minSubtotal: String(code?.minSubtotal ?? 0),
  maxDiscount: code?.maxDiscount != null ? String(code.maxDiscount) : '',
  startsAt: code ? dayOf(code.startsAt) : businessDay(),
  endsAt: code ? dayOf(code.endsAt) : addDays(businessDay(), DEFAULT_VALID_DAYS),
  usageLimit: code?.usageLimit != null ? String(code.usageLimit) : '',
  memberOnly: code?.memberOnly ?? false,
  active: code?.active ?? true,
})

function wholeNumber(raw: unknown, label: string, field: string, min: number, optional = false) {
  const text = String(raw ?? '').trim()
  if (!text) {
    if (optional) return null
    throw new ManagerError(`Nhập ${label}.`, field)
  }
  const value = Number(text)
  if (!Number.isInteger(value) || value < min)
    throw new ManagerError(
      `${label[0].toUpperCase()}${label.slice(1)} phải là số nguyên từ ${min} trở lên.`,
      field,
    )
  return value
}

export function parseDiscountForm(
  values: Record<string, string | boolean | string[]>,
  usedCount: number,
): DiscountCodeInput {
  const code = String(values.code ?? '').trim()
  if (!CODE_PATTERN.test(code))
    throw new ManagerError(
      'Mã gồm 3–30 ký tự chữ hoặc số, không dấu và không khoảng trắng.',
      'code',
    )
  const mode: DiscountMode = values.mode === 'AMOUNT' ? 'AMOUNT' : 'PERCENT'
  const value = wholeNumber(values.value, 'mức giảm', 'value', 1)!
  if (mode === 'PERCENT' && value > 100)
    throw new ManagerError('Giảm theo % phải từ 1 đến 100.', 'value')
  const minSubtotal = wholeNumber(
    values.minSubtotal || '0',
    'tạm tính tối thiểu',
    'minSubtotal',
    0,
  )!
  const maxDiscount =
    mode === 'PERCENT'
      ? wholeNumber(values.maxDiscount, 'mức giảm tối đa', 'maxDiscount', 1, true)
      : null
  const usageLimit = wholeNumber(values.usageLimit, 'số lượt dùng', 'usageLimit', 1, true)
  if (usageLimit !== null && usageLimit < usedCount)
    throw new ManagerError(
      `Số lượt dùng không được nhỏ hơn số lượt đã dùng (${usedCount}).`,
      'usageLimit',
    )
  const start = String(values.startsAt ?? '')
  const end = String(values.endsAt ?? '')
  if (!start) throw new ManagerError('Chọn ngày bắt đầu.', 'startsAt')
  if (!end) throw new ManagerError('Chọn ngày kết thúc.', 'endsAt')
  if (end < start)
    throw new ManagerError('Ngày kết thúc phải sau hoặc cùng ngày bắt đầu.', 'endsAt')
  return {
    code,
    mode,
    value,
    minSubtotal,
    maxDiscount,
    startsAt: dayAt(start, '00:00'),
    endsAt: dayAt(end, '23:59'),
    usageLimit,
    memberOnly: !!values.memberOnly,
    active: !!values.active,
  }
}
