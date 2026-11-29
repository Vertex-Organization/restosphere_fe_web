import { ApiError, apiRequest } from '../client'
import type { PaymentStatus, Reservation, ReservationRequest } from './types'

export interface ReservationSettings {
  onlineReservations: boolean
  timezone: string
  tableHoldMinutes: number
  bufferMinutes: number
  noShowMinutes: number
  /** Opening window in minutes from local midnight; close may exceed 1440 for overnight. Absent = no limit. */
  openMinutes?: number
  closeMinutes?: number
  areas: { id: string; name: string }[]
  bookingWindowDays: number
  depositRatePercent: number
  groupGuestThreshold: number
  groupDepositAmount: number
  closedDays: string[]
}

// Reservation endpoints return Vietnamese, customer-safe reasons; surface them instead of the generic message.
async function request<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    return await apiRequest<T>(path, options)
  } catch (error) {
    if (error instanceof ApiError && error.detail && error.status < 500)
      throw new ApiError(error.status, error.detail, error.detail, error.field)
    throw error
  }
}

export const reservationService = {
  async settings(): Promise<ReservationSettings> {
    const settings = await request<ReservationSettings>('reservations/settings')
    const integerInRange = (value: unknown, min: number, max: number) =>
      typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max
    if (
      !settings ||
      !integerInRange(settings.bookingWindowDays, 1, 365) ||
      !integerInRange(settings.depositRatePercent, 0, 100) ||
      !integerInRange(settings.groupGuestThreshold, 2, 200) ||
      !integerInRange(settings.groupDepositAmount, 0, 50_000_000) ||
      !Array.isArray(settings.closedDays) ||
      !settings.closedDays.every((day) => {
        if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
        const date = new Date(day)
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
      })
    )
      throw new Error('Cấu hình đặt bàn không hợp lệ. Vui lòng thử lại sau.')
    return settings
  },
  create: (body: ReservationRequest) =>
    request<Reservation>('reservations', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  async lookup(code: string, phone: string): Promise<Reservation | null> {
    try {
      return await request<Reservation>('reservations/lookup', {
        method: 'POST',
        body: JSON.stringify({ code: code.trim(), phone: phone.trim() }),
      })
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  },
  async paymentStatus(
    orderCode: number,
    code: string,
    phone: string,
  ): Promise<PaymentStatus | null> {
    try {
      return await request<PaymentStatus>('reservations/payment-status', {
        method: 'POST',
        body: JSON.stringify({ orderCode, code: code.trim(), phone: phone.trim() }),
      })
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  },
  cancel: (code: string, phone: string, reason: string) =>
    request<Reservation>('reservations/cancel', {
      method: 'POST',
      body: JSON.stringify({ code: code.trim(), phone: phone.trim(), reason: reason.trim() }),
    }),
}
