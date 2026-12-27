export const ADMIN_ROLES = [
  'RECEPTIONIST',
  'WAITER',
  'KITCHEN',
  'CASHIER',
  'MANAGER',
  'ADMIN',
] as const

export type AdminRole = (typeof ADMIN_ROLES)[number]
export type AccountStatus = 'ACTIVE' | 'LOCKED'

export interface AdminUser {
  id: string
  fullName: string
  email: string
  phone?: string | null
  role: AdminRole
  status: AccountStatus
  createdAt: string
  initials: string
}

/** One weekday of the opening hours; dayOfWeek is ISO (1 = Monday, 7 = Sunday). */
export interface OpeningHoursDay {
  dayOfWeek: number
  open: boolean
  /** HH:mm; a close at or before the open runs past midnight. Empty when closed. */
  openTime: string
  closeTime: string
}

export interface RestaurantProfile {
  name: string
  description: string
  address: string
  hotline: string
  email: string
  openingHours: string
  facebook: string
  instagram: string
  tiktok: string
  logoUrl: string
  coverUrl: string
  /** Footer bubble images of the guest site, at most 6. */
  bubbleImageUrls: string[]
  /**
   * Monday first; empty when no hours are configured. When sent, the server derives openingHours
   * from it as the summary the guest site shows.
   */
  weeklyHours?: OpeningHoursDay[]
}

export interface AdminSettings {
  onlineReservations: boolean
  tableHoldMinutes: number
  noShowMinutes: number
  bufferMinutes: number
  /** Guests and staff can book up to the end of today + this many days (restaurant timezone). */
  bookingWindowDays: number
  billing: {
    serviceChargePercent: number
    vatPercent: number
    bankAccount: string
    /** 6-digit napas BIN of the bank; with the account number it builds the static VietQR. */
    bankBin?: string
    bankName?: string
    bankAccountName?: string
  }
  timezone: string
  currency: string
  emailNotifications: boolean
  /** Minutes before the booked time at which the kitchen starts preordered dishes (10 to 180). */
  preorderLeadMinutes: number
  /** How many minutes before the booked time the front desk may check guests in (0 to 180). */
  earlyCheckInMinutes: number
}

export interface ReservationRules {
  bookingWindowDays: number
  depositRatePercent: number
  groupGuestThreshold: number
  groupDepositAmount: number
}

/** Inclusive date range (yyyy-MM-dd, restaurant timezone) on which no booking may start. */
export interface ClosedDay {
  id: string
  startDate: string
  endDate: string
  reason: string
}

export interface AuditLog {
  id: string
  at: string
  actor: string
  action:
    | 'ROLE_CHANGED'
    | 'ACCOUNT_LOCKED'
    | 'ACCOUNT_UNLOCKED'
    | 'RESTAURANT_UPDATED'
    | 'SETTINGS_UPDATED'
    | 'USER_CREATED'
  target: string
  result: 'SUCCESS' | 'FAILED'
}

export interface AdminData {
  users: AdminUser[]
  restaurant: RestaurantProfile
  settings: AdminSettings
  reservationRules: ReservationRules
  closedDays: ClosedDay[]
  auditLogs: AuditLog[]
}

export interface AuditLogFilters {
  action?: AuditLog['action']
  actor?: string
  from?: string
  to?: string
  limit?: number
}

export interface AdminService {
  load(signal?: AbortSignal): Promise<AdminData>
  execute(command: AdminCommand): Promise<AdminData>
  auditLogs(filters: AuditLogFilters, signal?: AbortSignal): Promise<AuditLog[]>
}

export type AdminCommand =
  | { type: 'user.role'; id: string; role: AdminRole }
  | { type: 'user.status'; id: string; status: AccountStatus }
  | {
      type: 'user.create'
      user: { fullName: string; email: string; phone?: string; role: AdminRole; password: string }
    }
  | {
      type: 'restaurant.image.upload'
      kind: 'logo' | 'cover' | 'bubble'
      contentType: string
      data: string
    }
  | { type: 'restaurant.image.remove'; kind: 'logo' | 'cover' }
  | { type: 'restaurant.bubble.remove'; index: number }
  | { type: 'restaurant.update'; restaurant: RestaurantProfile }
  | { type: 'settings.update'; settings: AdminSettings }
  | { type: 'reservationRules.update'; rules: ReservationRules }
  | { type: 'closedDay.create'; closedDay: Omit<ClosedDay, 'id'> }
  | { type: 'closedDay.delete'; id: string }
