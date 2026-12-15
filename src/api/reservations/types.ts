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
  /** A booking picked from the search page; cancelling asks for its own code. */
  | { ref: string; purpose?: 'change' | 'cancel' }

/**
 * One booking on the public search page. Anyone may search, so it never carries the phone, email,
 * note or full name, and a search by phone hides the booking code.
 */
export interface BookingSearchResult {
  ref: string
  code: string
  status: ReservationStatus
  date: string
  time: string
  guests: number
  areaName?: string
  /** Initials and the given name only (L. M. Khoa). */
  name: string
  /** price: unit price the booking was made at (whole VND). */
  items: { name: string; quantity: number; price?: number }[]
  depositAmount?: number
  depositPaid: boolean
  /** When the deposit must arrive; set once reception approved and asked for it. */
  depositDueAt?: string
  /** payOS link of the deposit while it is open and unpaid. */
  depositUrl?: string
  upcoming: boolean
  changeable: boolean
  /** Why the booking cannot be changed online (Vietnamese). */
  changeBlockedReason?: string
  cancellable: boolean
  /** When a cancelled, declined or no-show booking was closed, and the reason given. */
  closedAt?: string
  closedReason?: string
}

export interface BookingSearch {
  byCode: boolean
  results: BookingSearchResult[]
}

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
  /** Set once reception approves and asks for the deposit; absent before that. */
  dueAt?: string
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
