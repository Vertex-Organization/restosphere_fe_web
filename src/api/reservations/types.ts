export interface PreorderLine {
  dishId: string
  quantity: number
  name?: string
}

export type ReservationStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'SEATED'
  | 'COMPLETED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'NO_SHOW'

export interface ReservationRequest {
  /** yyyy-mm-dd */
  date: string
  /** HH:mm */
  time: string
  guests: number
  /** Empty means no preference; reception seats the guests in any zone with room. */
  areaId: string
  startsAt?: string
  durationMinutes?: number
  name: string
  phone: string
  email?: string
  note?: string
  items: PreorderLine[]
}

/** Which booking a guest wants to change: by code, or by the slot a duplicate booking hit. */
export type ChangeTarget =
  | { code: string; phone: string }
  | { phone: string; date: string; time: string; durationMinutes?: number }

export interface ChangeCodeSent {
  /** The booking's email, partly hidden (k***e@gmail.com). */
  email: string
  resendAfterSeconds: number
  expiresInSeconds: number
}

export interface ChangeGrant {
  /** Lets the guest save one change; valid for 30 minutes. */
  token: string
  reservation: Reservation
}

export interface Deposit {
  /** Whole VND. */
  amount: number
  dueAt: string
  paidAt?: string
  /** Transfer note the customer must use. */
  reference: string
  /** The payOS link the guest pays; present only while the deposit is unpaid. */
  payos?: { paymentId: string; orderCode: number; checkoutUrl: string; qrCode?: string }
}

export interface PaymentStatus {
  status: string
  paid: boolean
  reservationStatus?: ReservationStatus
}

export interface Reservation extends ReservationRequest {
  code: string
  status: ReservationStatus
  createdAt: string
  startsAt: string
  durationMinutes: number
  areaName: string
  deposit?: Deposit
}
