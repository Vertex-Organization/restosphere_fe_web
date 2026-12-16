// Cashier / billing domain model.
//
// Entity names and the Bill status enum follow the RestoSphere staff app
// (restosphere-fe-mobile/src/features/{orders,billing,tables}/types.ts) so the
// Waiter → Cashier hand-off uses one vocabulary:
//   TableSession  one seating of guests at a table ("lượt sử dụng bàn")
//   Order         one ordering round of that session ("lượt gọi món")
//   OrderItem     one dish line inside an order
//   Bill          the single invoice of a session, covering every order
//   Payment       one money movement against a bill (a bill may have several)

import type { SentItemStatus, StaffRole } from '../kitchen/types'

export type { SentItemStatus, StaffRole }

export type CashierPermission =
  | 'bills.view'
  | 'bills.prepare'
  | 'payments.create'
  | 'payments.view'
  | 'payments.confirm_transfer'
  | 'receipts.print'
  | 'transactions.view'
  | 'discounts.request'
  | 'requests.create'
  | 'shifts.view'
  | 'shifts.manage'

export interface CashierStaff {
  id: string
  name: string
  username: string
  role: StaffRole
  position: string
  permissions: CashierPermission[]
  /** Largest discount, in percent of the subtotal, this person may apply without approval. */
  discountLimitPercent: number
}

export type TableStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'OUT_OF_SERVICE'

export interface RestaurantTable {
  id: string
  code: string
  area: string
  capacity: number
  /** Changed only by the waiter/reception flow (guest left, cleaned), never by payment. */
  status: TableStatus
}

export interface TableSession {
  id: string
  tableId: string
  billId?: string
  guests: number
  waiterId: string
  openedAt: string
  guestLeftAt?: string
  closedAt?: string
}

export interface Order {
  id: string
  code: string
  sessionId: string
  waiterId: string
  sequence: number
  submittedAt: string
}

export interface OrderItem {
  id: string
  orderId: string
  menuItemId: string
  name: string
  /** Whole đồng, as priced when ordered. */
  unitPrice: number
  quantity: number
  note: string
  status: SentItemStatus
  servedAt?: string
  cancelledAt?: string
  cancellationReason?: string
}

/** Same values as the staff app's PaymentStatus for a bill. */
export type BillStatus = 'UNPAID' | 'PAID'

export type DiscountMode = 'PERCENT' | 'AMOUNT'
/** What the cashier did with a deposit bigger than the bill. */
export type SurplusChoice = 'REFUND_CASH' | 'VOLUNTARY'

export interface BillDiscount {
  mode: DiscountMode
  /** Percent (1–100) or amount in đồng, as entered. */
  value: number
  code?: string
  reason: string
  appliedBy: string
  appliedAt: string
  /** Set when the discount came from an approved request. */
  requestId?: string
  approvedBy?: string
}

export interface BillTotals {
  subtotal: number
  discount: number
  serviceCharge: number
  tax: number
  total: number
}

export interface BillEvent {
  at: string
  by: string
  text: string
}

export interface Bill {
  id: string
  code: string
  sessionId: string
  /** Table a merged bill is shown as (chosen by the waiter); absent means its first table. */
  representativeTableId?: string
  status: BillStatus
  /** Incremented on every change; money commands must send the version they saw. */
  version: number
  createdAt: string
  requestedAt?: string
  requestedBy?: string
  paidAt?: string
  discount?: BillDiscount
  /** Reservation deposit already counted against this bill, in đồng. */
  deposit?: number
  /** Deposit paid beyond the bill total: money owed back to the guest (refunded by hand). */
  depositRefund?: number
  /** How the surplus was settled once the bill closed; absent when there was none. */
  depositSurplusMethod?: SurplusChoice
  /** What is still to be collected, as the server computes it. */
  outstanding?: number
  /** Server-computed snapshot, refreshed whenever items or adjustments change. */
  totals: BillTotals
  history: BillEvent[]
}

export type PaymentMethod = 'CASH' | 'PAYOS' | 'MANUAL_TRANSFER'

/**
 * PENDING   transfer requested, money not verified yet
 * SUCCEEDED money received (cash counted, or transfer verified)
 * FAILED    bank reported a problem (wrong amount, expired…)
 * CANCELLED pending transfer withdrawn before money arrived
 * VOIDED    a succeeded payment reversed through an approved request
 */
export type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'VOIDED'

export interface Payment {
  id: string
  code: string
  billId: string
  shiftId: string
  method: PaymentMethod
  status: PaymentStatus
  amount: number
  /** Cash only: what the guest handed over and the change given back. */
  tendered?: number
  change?: number
  /** payOS only: the link the guest can pay, its QR content and the payOS order code. */
  checkoutUrl?: string
  qrCode?: string
  orderCode?: number
  /** A deposit belongs to a reservation until the guest checks in. */
  reservationId?: string
  proofImageUrl?: string
  /** Manual transfer only: the unique text the guest types as the transfer description. */
  transferContent?: string
  /** Bank transaction reference, once verified. */
  bankReference?: string
  /** 'BANK' when confirmed by the bank notification, otherwise the staff id who checked it. */
  verifiedBy?: string
  createdBy: string
  createdAt: string
  completedAt?: string
  failureReason?: string
  cancelledBy?: string
  voidedAt?: string
  voidedBy?: string
  voidRequestId?: string
}

export type RequestType =
  | 'DISCOUNT'
  | 'BILL_ADJUSTMENT'
  | 'PAYMENT_VOID'
  | 'MERGE_TABLE'
  | 'SPLIT_TABLE'
  /** A waiter asks to cancel a dish the kitchen started, finished or served; cashier or manager decides. */
  | 'CANCEL_ITEM'
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'

export interface CashierRequest {
  id: string
  code: string
  type: RequestType
  status: RequestStatus
  billId: string
  /** What the request acts on; same shape as the manager's Approval. */
  targetType: 'BILL' | 'PAYMENT' | 'ORDER_ITEM' | 'TABLE_SESSION'
  targetId: string
  /** Amount in đồng the request affects (the manager's limit is compared against it). */
  amount: number
  /** PAYMENT_VOID */
  paymentId?: string
  /** BILL_ADJUSTMENT / CANCEL_ITEM: the line to remove from the bill. */
  itemId?: string
  /** DISCOUNT */
  discount?: { mode: DiscountMode; value: number; amount: number }
  /** MERGE_TABLE / SPLIT_TABLE: JSON detail of the change. */
  payload?: string
  reason: string
  requestedBy: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
  decisionNote?: string
}

export interface CashierShift {
  id: string
  code: string
  cashierId: string
  status: 'OPEN' | 'CLOSED'
  openedAt: string
  openingFloat: number
  scheduledShiftId?: string
  closedAt?: string
  /** Snapshot at closing: opening float + cash received. */
  expectedCash?: number
  countedCash?: number
  closingNote?: string
  /** Deposit surplus refunded in cash from this drawer so far (server value, open shifts only). */
  cashRefunds?: number
}

/** A shift the manager assigned to a cashier (the manager module owns the schedule). */
export interface ScheduledShift {
  id: string
  name: string
  start: string
  end: string
  cashierId: string
}

export type CashierNotificationKind =
  | 'TRANSFER_RECEIVED'
  | 'TRANSFER_FAILED'
  | 'REQUEST_DECIDED'
  | 'TABLE_CHANGE_REQUEST'
  | 'TABLE_CHANGE_DECIDED'

export interface CashierNotification {
  id: string
  kind: CashierNotificationKind
  title: string
  body: string
  at: string
  billId?: string
  requestId?: string
  paymentId?: string
  /** Read state is per cashier. */
  readBy: string[]
}

/** Messages the cashier side sends to other roles (shown only in the dev simulator). */
export type OutboxKind =
  | 'BILL_UPDATED'
  | 'PAYMENT'
  | 'PAYMENT_VOIDED'
  | 'APPROVAL'
  | 'REQUEST_WITHDRAWN'
  | 'CASHIER_SHIFT_CLOSED'

export interface OutboxMessage {
  id: string
  kind: OutboxKind
  audience: StaffRole
  staffId?: string
  title: string
  body: string
  at: string
}

/**
 * Restaurant billing settings. In production these come from the backend
 * (maintained by Admin). Nothing here assumes VAT or a service charge: a rate
 * of null means the line is not charged and not shown.
 */
export interface BillingConfig {
  restaurantName: string
  address?: string
  /** Basis points (1% = 100) or null when not charged. */
  serviceChargeRate: number | null
  taxRate: number | null
  /** Which payment methods the restaurant can actually record. */
  methods: Record<PaymentMethod, boolean>
  /** False while cashier shifts are turned off on the server: no shift screens, no "open a shift" step. */
  shiftsEnabled: boolean
}

export interface MenuEntry {
  id: string
  name: string
  price: number
  /** Dish photo; drinks may have none. */
  imageUrl?: string
}

/** A booking reception handed to the cashier to take the deposit in cash. */
export interface PendingDeposit {
  reservationId: string
  code: string
  customerName: string
  phone: string
  startsAt: string
  /** What is still owed: the whole deposit, or only the top-up when `topUp` is true. */
  amount: number
  dueAt: string
  requestedAt: string
  /** Top-up for dishes reception added after confirming; older servers leave it out. */
  topUp?: boolean
}

export interface CashierData {
  schema: 1
  seedDay: string
  /** Monotonic data revision; a slower response never replaces newer data. */
  revision: number
  nextId: number
  counters: { bill: number; payment: number; request: number; shift: number; order: number }
  config: BillingConfig
  staff: CashierStaff[]
  menu: MenuEntry[]
  tables: RestaurantTable[]
  sessions: TableSession[]
  orders: Order[]
  items: OrderItem[]
  bills: Bill[]
  payments: Payment[]
  requests: CashierRequest[]
  shifts: CashierShift[]
  scheduledShifts: ScheduledShift[]
  notifications: CashierNotification[]
  pendingDeposits: PendingDeposit[]
  outbox: OutboxMessage[]
  /** Idempotency keys already processed → payment id, so a retried submit never charges twice. */
  processedKeys: Record<string, string>
}

/** Everything a cashier can ask the system to do. There is deliberately no
 * command that approves a request, frees a table or marks a dish served. */
export type CashierCommand =
  | { type: 'remove-discount'; billId: string; billVersion: number }
  | {
      type: 'apply-discount-code'
      billId: string
      billVersion: number
      code: string
      phone?: string
    }
  | { type: 'request-void'; paymentId: string; reason: string }
  | { type: 'withdraw-request'; requestId: string }
  | { type: 'decide-table-change'; requestId: string; approve: boolean; reason: string }
  | {
      type: 'pay-cash'
      billId: string
      billVersion: number
      amount: number
      tendered: number
      idempotencyKey: string
    }
  | { type: 'create-payos-link'; billId: string; billVersion: number }
  | { type: 'close-zero'; billId: string; billVersion: number; surplus?: SurplusChoice }
  | { type: 'refresh-payment'; paymentId: string }
  | { type: 'cancel-payos-link'; billId: string }
  | { type: 'deposit-cash'; reservationId: string; tendered: number; idempotencyKey: string }
  | { type: 'open-shift'; openingFloat: number; scheduledShiftId?: string }
  | { type: 'close-shift'; shiftId: string; countedCash: number; note: string }
  | { type: 'read-notifications'; ids?: string[] }

export interface CommandResult {
  data: CashierData
  summary: string
  /** Id of the payment/request/shift the command created or changed. */
  ref?: string
}

export type CashierErrorCode = 'FORBIDDEN' | 'CONFLICT' | 'INVALID' | 'NOT_FOUND' | 'NETWORK'

export class CashierError extends Error {
  readonly code: CashierErrorCode
  readonly field?: string

  constructor(code: CashierErrorCode, message: string, field?: string) {
    super(message)
    this.name = 'CashierError'
    this.code = code
    this.field = field
  }
}
