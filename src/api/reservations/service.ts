import { ApiError, apiRequest } from '../client'
import type {
  BookingSearch,
  ChangeCodeSent,
  ChangeGrant,
  ChangeTarget,
  PaymentStatus,
  Reservation,
  ReservationRequest,
} from './types'

export interface ReservationSettings {
  onlineReservations: boolean
  timezone: string
  tableHoldMinutes: number
  bufferMinutes: number
  noShowMinutes: number
  /** Online parties of at least this size must book `largeGroupNoticeHours` ahead. */
  largeGroupGuests: number
  largeGroupNoticeHours: number
  bookingWindowDays: number
  /** Share of the pre-ordered dishes taken as deposit (0–100). */
  depositRatePercent?: number
  /** Last date (yyyy-MM-dd, restaurant timezone) a booking may start on. */
  lastBookableDate: string
  /** Upcoming closed ranges (inclusive yyyy-MM-dd); no booking may start on them. */
  closedDays: { startDate: string; endDate: string; reason: string }[]
  /** Opening window in minutes from local midnight; close may exceed 1440 for overnight. Absent = no limit. */
  openMinutes?: number
  closeMinutes?: number
  areas: { id: string; name: string }[]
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
  settings: () => request<ReservationSettings>('reservations/settings'),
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
  /** Mails a one-time code to the booking's email before the guest may change it. */
  sendChangeCode: (target: ChangeTarget) =>
    request<ChangeCodeSent>('reservations/change/otp', {
      method: 'POST',
      body: JSON.stringify(target),
    }),
  verifyChangeCode: (target: ChangeTarget, otp: string) =>
    request<ChangeGrant>('reservations/change/verify', {
      method: 'POST',
      body: JSON.stringify({ ...target, otp: otp.trim() }),
    }),
  change: (token: string, body: ReservationRequest) =>
    request<Reservation>('reservations/change', {
      method: 'POST',
      body: JSON.stringify({ ...body, token }),
    }),
  search: (query: string) =>
    request<BookingSearch>('reservations/search', {
      method: 'POST',
      body: JSON.stringify({ query: query.trim() }),
    }),
  cancelWithCode: (token: string, reason: string) =>
    request<Reservation>('reservations/change/cancel', {
      method: 'POST',
      body: JSON.stringify({ token, reason: reason.trim() }),
    }),
  cancel: (code: string, phone: string, reason: string) =>
    request<Reservation>('reservations/cancel', {
      method: 'POST',
      body: JSON.stringify({ code: code.trim(), phone: phone.trim(), reason: reason.trim() }),
    }),
}
