import { ApiError } from '../client'
import { authenticatedRequest } from '../auth'
import { ManagerError } from './rules'
import type { DiscountCode, DiscountCodeInput } from './discountForm'

interface DiscountCodeDto {
  id: string
  code: string
  mode: string
  value: number | string
  minSubtotal?: number | string | null
  maxDiscount?: number | string | null
  startsAt?: string | null
  endsAt?: string | null
  usageLimit?: number | string | null
  usedCount?: number | string | null
  memberOnly?: boolean | null
  active?: boolean | null
}

const optionalNumber = (value: number | string | null | undefined) =>
  value === null || value === undefined || value === '' ? null : Number(value)

const toDiscountCode = (dto: DiscountCodeDto): DiscountCode => ({
  id: dto.id,
  code: dto.code,
  mode: dto.mode === 'AMOUNT' ? 'AMOUNT' : 'PERCENT',
  value: Number(dto.value),
  minSubtotal: Number(dto.minSubtotal ?? 0),
  maxDiscount: optionalNumber(dto.maxDiscount),
  startsAt: dto.startsAt ?? null,
  endsAt: dto.endsAt ?? null,
  usageLimit: optionalNumber(dto.usageLimit),
  usedCount: Number(dto.usedCount ?? 0),
  memberOnly: !!dto.memberOnly,
  active: dto.active !== false,
})

const BASE = 'manager/discount-codes'
export const discountCodeService = {
  async list(signal?: AbortSignal) {
    const rows = await authenticatedRequest<DiscountCodeDto[] | null>(BASE, { signal })
    return (rows ?? []).map(toDiscountCode)
  },
  async create(input: DiscountCodeInput) {
    return toDiscountCode(
      await authenticatedRequest<DiscountCodeDto>(BASE, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    )
  },
  async update(id: string, input: DiscountCodeInput) {
    return toDiscountCode(
      await authenticatedRequest<DiscountCodeDto>(`${BASE}/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify({ ...input, code: undefined }),
      }),
    )
  },
  async setActive(id: string, active: boolean) {
    await authenticatedRequest<unknown>(`${BASE}/${encodeURIComponent(id)}/active`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    })
  },
  async remove(id: string) {
    await authenticatedRequest<unknown>(`${BASE}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
  },
}

export function describeDiscountError(error: unknown, conflict: string) {
  if (error instanceof ApiError) {
    if (error.status === 409) return new ManagerError(error.detail ?? conflict)
    const [field, message] = Object.entries(error.errors ?? {})[0] ?? []
    if (message) return new ManagerError(message, field)
    return new ManagerError(error.detail ?? error.message, error.field)
  }
  return error instanceof Error ? error : new Error('Không thể lưu mã giảm giá.')
}
