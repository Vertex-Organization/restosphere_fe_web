import { filterByRange } from '../kitchen/dayGroups'
import { BILL_STATUS_LABEL, REQUEST_TYPE_LABEL } from './labels'
import { formatVnd, isBillable } from './money'
import type {
  Bill,
  BillStatus,
  CashierData,
  CashierPermission,
  CashierRequest,
  CashierShift,
  CashierStaff,
  Order,
  OrderItem,
  Payment,
  RestaurantTable,
  ScheduledShift,
  SurplusChoice,
  TableSession,
} from './types'
import { countUnread } from './unread'

export function hasPermission(
  user: CashierStaff | null | undefined,
  permission: CashierPermission,
) {
  return !!user && user.role === 'CASHIER' && user.permissions.includes(permission)
}

export function staffName(data: CashierData, id?: string) {
  if (!id) return ''
  if (id === 'BANK') return 'Ngân hàng'
  return data.staff.find((s) => s.id === id)?.name ?? 'Không rõ nhân viên'
}

/** Cashier shifts can be turned off on the server; the cashier then works without opening one. */
export function shiftsEnabled(data: CashierData) {
  return data.config.shiftsEnabled !== false
}

export function openShiftOf(data: CashierData, staffId: string): CashierShift | undefined {
  return data.shifts.find((s) => s.cashierId === staffId && s.status === 'OPEN')
}

const SHIFT_EARLY_OPEN_MS = 30 * 60_000
const DAY_MS = 24 * 3_600_000

function parseShiftBound(value: string, now: Date) {
  const clock = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(value)
  if (clock) {
    const date = new Date(now)
    date.setHours(Number(clock[1]), Number(clock[2]), 0, 0)
    return date.getTime()
  }
  const parsed = Date.parse(value)
  return Number.isNaN(parsed) ? null : parsed
}

export function scheduledShiftWindow(shift: ScheduledShift, now: Date) {
  const start = parseShiftBound(shift.start, now)
  const end = parseShiftBound(shift.end, now)
  if (start === null || end === null) return null
  return { start: new Date(start), end: new Date(end <= start ? end + DAY_MS : end) }
}

/** Shifts assigned to the cashier that can be opened right now: from 30 minutes before start until end. */
export function openableScheduledShifts(data: CashierData, cashierId: string, now: Date) {
  return data.scheduledShifts.flatMap((shift) => {
    if (shift.cashierId !== cashierId) return []
    const window = scheduledShiftWindow(shift, now)
    if (!window) return []
    const time = now.getTime()
    const open =
      time >= window.start.getTime() - SHIFT_EARLY_OPEN_MS && time <= window.end.getTime()
    return open ? [{ shift, ...window }] : []
  })
}

export const SHIFT_MAX_OPEN_MS = 12 * 3_600_000

/** An open shift is overdue once its scheduled end has passed or it has been open for over 12 hours. */
export function isShiftOverdue(data: CashierData, shift: CashierShift, now: Date) {
  if (shift.status !== 'OPEN') return false
  const opened = Date.parse(shift.openedAt)
  if (Number.isNaN(opened)) return false
  if (now.getTime() - opened > SHIFT_MAX_OPEN_MS) return true
  const scheduled = data.scheduledShifts.find((s) => s.id === shift.scheduledShiftId)
  const window = scheduled && scheduledShiftWindow(scheduled, new Date(opened))
  return !!window && now.getTime() > window.end.getTime()
}

export const sessionItems = (data: CashierData, sessionId: string) => {
  const orderIds = new Set(data.orders.filter((o) => o.sessionId === sessionId).map((o) => o.id))
  return data.items.filter((i) => orderIds.has(i.orderId))
}

export const billPayments = (data: CashierData, billId: string) =>
  data.payments
    .filter((p) => p.billId === billId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))

export const succeededTotal = (payments: Payment[]) =>
  payments.reduce((sum, p) => (p.status === 'SUCCEEDED' ? sum + p.amount : sum), 0)

/** Requests that freeze the bill's amount until a manager decides. */
export const BLOCKING_REQUESTS: CashierRequest['type'][] = ['DISCOUNT', 'BILL_ADJUSTMENT']

/** One ordering round. Dishes of a merged bill belong to the bill, not to one of its tables. */
export interface OrderRound {
  order: Order
  items: OrderItem[]
}

export interface BillView {
  bill: Bill
  session: TableSession
  table: RestaurantTable
  /** Every table sharing this bill (one entry when not merged). */
  tables: RestaurantTable[]
  /** The table a merged bill is shown as. */
  representative: RestaurantTable
  merged: boolean
  /** Tables of the bill still waiting to be cleaned. */
  toClean: RestaurantTable[]
  /** Guests of every table on the bill. */
  guests: number
  waiterName: string
  rounds: OrderRound[]
  items: OrderItem[]
  payments: Payment[]
  /** Sum of succeeded payments. */
  paid: number
  /** Money collected at the counter: succeeded payments minus the reservation deposit. */
  counterPaid: number
  remaining: number
  pending?: Payment
  /** Latest payment was a failed transfer that has not been replaced yet. */
  failed?: Payment
  requests: CashierRequest[]
  blockingRequest?: CashierRequest
  /** Billable dishes the guests have not received yet. */
  unserved: OrderItem[]
  /** Number of dishes (quantities of billable lines). */
  dishCount: number
}

/** Every session on the bill (merged tables share one), including those payment has closed. */
function billSessions(data: CashierData, bill: Bill) {
  return data.sessions.filter((s) => s.id === bill.sessionId || s.billId === bill.id)
}

const byCode = (a?: RestaurantTable, b?: RestaurantTable) =>
  (a?.code ?? '').localeCompare(b?.code ?? '', 'vi', { numeric: true })

export function billTables(data: CashierData, bill: Bill) {
  const ids = new Set(billSessions(data, bill).map((s) => s.tableId))
  return data.tables.filter((t) => ids.has(t.id)).sort(byCode)
}

/** Every table code, in order: `A01 + A04 + A05`. Only for the expanded member list. */
export const tableCodeList = (tables: readonly { code: string }[]) =>
  tables.map((t) => t.code).join(' + ') || '—'

/**
 * Same wording as the waiter app: `A01`, or for a merged bill its representative table and the
 * size of the group, `A04 · ghép 3 bàn`. The member tables are shown only on demand.
 */
export function mergedTableTitle(
  tables: readonly { id?: string; code: string }[],
  representative?: { code: string },
) {
  if (tables.length < 2) return tables[0]?.code ?? '—'
  return `${(representative ?? tables[0]).code} · ghép ${tables.length} bàn`
}

/** Title of a bill's tables. */
export const billTableTitle = (view: Pick<BillView, 'tables' | 'representative'>) =>
  mergedTableTitle(view.tables, view.representative)

/** Tables of the bill no one has cleaned yet: still seated, or paid and not used since. */
function tablesToClean(data: CashierData, bill: Bill) {
  const waiting = new Set(
    billSessions(data, bill)
      .filter(
        (session) =>
          !session.closedAt ||
          (data.tables.some((t) => t.id === session.tableId && t.status === 'CLEANING') &&
            !data.sessions.some(
              (other) =>
                other.id !== session.id &&
                other.tableId === session.tableId &&
                (!other.closedAt || other.openedAt >= session.openedAt),
            )),
      )
      .map((session) => session.tableId),
  )
  return billTables(data, bill).filter((t) => waiting.has(t.id))
}

/** What a paid bill says about its tables; a merged bill names each of them. */
export function cleaningNote({ tables, toClean }: Pick<BillView, 'tables' | 'toClean'>) {
  if (tables.length < 2) return toClean.length ? 'bàn cần dọn' : 'bàn đã dọn'
  const done = tables.filter((t) => !toClean.some((waiting) => waiting.id === t.id))
  return [
    toClean.length ? `Bàn ${tableCodeList(toClean)} cần dọn` : '',
    done.length ? `Bàn ${tableCodeList(done)} đã dọn` : '',
  ]
    .filter(Boolean)
    .join(' · ')
}

export function billView(data: CashierData, billId: string): BillView | null {
  const bill = data.bills.find((b) => b.id === billId)
  const session = bill && data.sessions.find((s) => s.id === bill.sessionId)
  const table = session && data.tables.find((t) => t.id === session.tableId)
  if (!bill || !session || !table) return null

  // Every round of every session on the bill, as one list in the order they were sent.
  const sessions = billSessions(data, bill)
  const tables = billTables(data, bill)
  const rounds = data.orders
    .filter((o) => sessions.some((s) => s.id === o.sessionId))
    .map((order) => ({
      order,
      items: data.items.filter((i) => i.orderId === order.id),
    }))
    .sort(
      (a, b) =>
        (a.order.submittedAt ?? '').localeCompare(b.order.submittedAt ?? '') ||
        a.order.sequence - b.order.sequence,
    )
  const items = rounds.flatMap((r) => r.items)
  const payments = billPayments(data, bill.id)
  const paid = succeededTotal(payments)
  const last = payments.at(-1)
  const requests = data.requests
    .filter((r) => r.billId === bill.id)
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt))
  return {
    bill,
    session,
    table,
    tables,
    representative: tables.find((t) => t.id === bill.representativeTableId) ?? table,
    merged: tables.length > 1,
    toClean: tablesToClean(data, bill),
    guests: sessions.reduce((sum, member) => sum + member.guests, 0),
    waiterName: staffName(data, session.waiterId),
    rounds,
    items,
    payments,
    paid,
    counterPaid: Math.max(0, paid - (bill.deposit ?? 0)),
    remaining: Math.max(0, bill.outstanding ?? bill.totals.total - paid),
    pending: payments.find((p) => p.status === 'PENDING'),
    failed: last?.status === 'FAILED' ? last : undefined,
    requests,
    blockingRequest: requests.find(
      (r) => r.status === 'PENDING' && BLOCKING_REQUESTS.includes(r.type),
    ),
    unserved: items.filter((i) => isBillable(i) && i.status !== 'SERVED'),
    dishCount: items.filter(isBillable).length,
  }
}

export type PaymentBlockCode =
  | 'NO_PERMISSION'
  | 'PAID'
  | 'UNSERVED'
  | 'REQUEST_PENDING'
  | 'TRANSFER_PENDING'
  | 'NO_SHIFT'
  | 'EMPTY_BILL'
  | 'NOTHING_DUE'

export interface Block {
  code: PaymentBlockCode
  text: string
}

/** Why a new payment cannot be taken right now (null when it can). The mock
 * backend enforces the same rules; the UI uses them to explain disabled actions. */
export function paymentBlock(data: CashierData, view: BillView, actor: CashierStaff): Block | null {
  const { bill } = view
  if (!hasPermission(actor, 'payments.create'))
    return { code: 'NO_PERMISSION', text: 'Tài khoản không có quyền thu tiền.' }
  if (bill.status === 'PAID') return { code: 'PAID', text: 'Hóa đơn đã thanh toán đủ.' }
  if (view.unserved.length) {
    return {
      code: 'UNSERVED',
      text: `Còn ${view.unserved.length} món chưa phục vụ. Đối soát với phục vụ trước khi thu.`,
    }
  }
  if (view.blockingRequest) {
    const r = view.blockingRequest
    return {
      code: 'REQUEST_PENDING',
      text: `Đang chờ Quản lý duyệt yêu cầu ${REQUEST_TYPE_LABEL[r.type].toLowerCase()}.`,
    }
  }
  if (view.pending)
    return {
      code: 'TRANSFER_PENDING',
      text: `Đang chờ xác nhận chuyển khoản ${formatVnd(view.pending.amount)}.`,
    }
  if (shiftsEnabled(data) && !openShiftOf(data, actor.id))
    return { code: 'NO_SHIFT', text: 'Mở ca thu ngân trước khi thu tiền.' }
  // No dish and no deposit: no money is involved, so the waiter releases the table instead.
  if (view.dishCount === 0 && !bill.deposit)
    return {
      code: 'EMPTY_BILL',
      text: 'Hóa đơn chưa có món. Phục vụ hủy bàn trống trên ứng dụng, thu ngân không cần đóng.',
    }
  if (view.remaining <= 0) return { code: 'NOTHING_DUE', text: 'Không còn số tiền phải thu.' }
  return null
}

/** Why the discount on this bill cannot be changed (empty when it can). */
export const needsMemberPhone = (message: string) => /số điện thoại|sđt/i.test(message)

/** Line shown on the bill and the receipt when the deposit was larger than the bill. */
export function depositRefundText(amount?: number) {
  return amount && amount > 0 ? `Cọc dư cần hoàn: ${formatVnd(amount)}` : ''
}

/** Empty when the bill can close; otherwise why the cashier must first settle the surplus. */
export function surplusChoiceError(refund: number | undefined, choice?: SurplusChoice) {
  if (!refund || refund <= 0 || choice) return ''
  return `Chọn cách xử lý phần cọc dư ${formatVnd(refund)} trước khi đóng hóa đơn.`
}

/** Why this transaction cannot be sent to the manager for cancelling; null when it can. */
export function voidRequestBlock(
  data: CashierData,
  payment: Payment,
  actor: CashierStaff,
): string | null {
  if (!hasPermission(actor, 'requests.create')) return 'Tài khoản không có quyền xin hủy giao dịch.'
  if (payment.method !== 'CASH') return 'Chỉ hủy được giao dịch tiền mặt.'
  if (payment.status !== 'SUCCEEDED' || payment.reservationId)
    return 'Chỉ hủy được giao dịch thu hóa đơn đã thành công.'
  if (shiftsEnabled(data) && data.shifts.find((s) => s.id === payment.shiftId)?.status !== 'OPEN')
    return 'Ca của giao dịch đã đóng, không hủy được.'
  if (data.requests.some((r) => r.paymentId === payment.id && r.status === 'PENDING'))
    return 'Đã có yêu cầu hủy đang chờ quản lý duyệt.'
  return null
}

export function discountBlock(view: BillView, actor: CashierStaff) {
  if (!hasPermission(actor, 'discounts.request')) return 'Tài khoản không có quyền giảm giá.'
  if (view.bill.status === 'PAID') return 'Hóa đơn đã thanh toán.'
  if (view.payments.some((p) => p.status === 'SUCCEEDED' || p.status === 'PENDING'))
    return 'Hóa đơn đã có giao dịch, không thể đổi giảm giá.'
  if (view.blockingRequest) return 'Đang có yêu cầu chờ duyệt.'
  if (view.bill.totals.subtotal <= 0) return 'Chưa có món để giảm giá.'
  return ''
}

// ── Counter list ──────────────────────────────────────────────────────────

export type PosFilter = 'serving' | 'paid' | 'all'

export interface PosRow {
  billId: string
  billCode: string
  tableCode: string
  /** Every table of a merged bill, for a tooltip. */
  tableList: string
  merged: boolean
  area: string
  guests: number
  status: BillStatus
  openedAt: string
  paidAt?: string
  dishCount: number
  total: number
  remaining: number
  hasDeposit: boolean
  hasDiscount: boolean
  transferPending: boolean
  transferFailed: boolean
  requestPending: boolean
  unserved: number
  cleaned: boolean
  search: string
}

function sameDay(a: string, now: number) {
  const x = new Date(a)
  const y = new Date(now)
  return (
    x.getFullYear() === y.getFullYear() &&
    x.getMonth() === y.getMonth() &&
    x.getDate() === y.getDate()
  )
}

/** Bills worth showing at the counter: every open session, plus bills paid today.
 * Empty tables have no session and never appear here. */
export function posRows(data: CashierData, now: number): PosRow[] {
  const rows: PosRow[] = []
  for (const bill of data.bills) {
    const session = data.sessions.find((s) => s.id === bill.sessionId)
    if (!session) continue
    const visible =
      !session.closedAt || (bill.status === 'PAID' && !!bill.paidAt && sameDay(bill.paidAt, now))
    if (!visible) continue
    const view = billView(data, bill.id)
    if (!view) continue
    rows.push({
      billId: bill.id,
      billCode: bill.code,
      tableCode: billTableTitle(view),
      tableList: tableCodeList(view.tables),
      merged: view.merged,
      area: view.table.area,
      guests: view.guests,
      status: bill.status,
      openedAt: session.openedAt,
      paidAt: bill.paidAt,
      dishCount: view.dishCount,
      total: bill.totals.total,
      remaining: view.remaining,
      hasDeposit: (bill.deposit ?? 0) > 0,
      hasDiscount: !!bill.discount,
      transferPending: !!view.pending,
      transferFailed: !!view.failed,
      requestPending: !!view.blockingRequest,
      unserved: view.unserved.length,
      cleaned: !view.toClean.length,
      search: `${view.tables.map((t) => t.code).join(' ')} ${bill.code} ${view.table.area} ${BILL_STATUS_LABEL[bill.status]}`,
    })
  }
  const rank: Record<BillStatus, number> = { UNPAID: 0, PAID: 1 }
  return rows.sort(
    (a, b) =>
      rank[a.status] - rank[b.status] ||
      // Newest payment first.
      (a.status === 'PAID' ? (b.paidAt ?? '').localeCompare(a.paidAt ?? '') : 0) ||
      a.openedAt.localeCompare(b.openedAt),
  )
}

/** Paid bills list starts at the open shift, or at midnight when no shift is open. */
export function paidSinceOf(data: CashierData, staffId: string, now: number) {
  const shift = openShiftOf(data, staffId)
  if (shift) return Date.parse(shift.openedAt)
  const midnight = new Date(now)
  midnight.setHours(0, 0, 0, 0)
  return midnight.getTime()
}

export function matchesFilter(row: PosRow, filter: PosFilter, paidSince = 0) {
  switch (filter) {
    case 'serving':
      return row.status === 'UNPAID'
    case 'paid':
      return row.status === 'PAID' && !!row.paidAt && Date.parse(row.paidAt) >= paidSince
    default:
      return true
  }
}

const POS_TABS: Exclude<PosFilter, 'all'>[] = ['serving', 'paid']

/** The counter tab a bill belongs to, or null when no tab lists it (e.g. paid before the open shift). */
export function tabForRow(row: PosRow, paidSince = 0) {
  return POS_TABS.find((tab) => matchesFilter(row, tab, paidSince)) ?? null
}

// ── Requests ──────────────────────────────────────────────────────────────

export const REQUEST_STALE_MINUTES = 30

/** A pending request that has waited longer than 30 minutes. */
export function isRequestStale(request: CashierRequest, now: number) {
  if (request.status !== 'PENDING') return false
  const at = Date.parse(request.requestedAt)
  return !Number.isNaN(at) && now - at > REQUEST_STALE_MINUTES * 60_000
}

/** Handled (approved, rejected or withdrawn) today; falls back to the request time if undated. */
export function isHandledToday(request: CashierRequest, now: number) {
  if (request.status === 'PENDING') return false
  return sameDay(request.decidedAt ?? request.requestedAt, now)
}

// ── Shift ─────────────────────────────────────────────────────────────────

export interface ShiftSummary {
  count: number
  cash: number
  cashCount: number
  transfer: number
  transferCount: number
  /** All money received in the shift, whatever the method. */
  revenue: number
  pendingCount: number
  pendingAmount: number
  voidedCount: number
  failedCount: number
  /** Deposit surplus paid back to guests in cash from this drawer. */
  cashRefunds: number
  /** Opening float + cash received − cash refunds. This is what the drawer should hold, not the revenue. */
  expectedCash: number
}

export function shiftSummary(data: CashierData, shift: CashierShift): ShiftSummary {
  const summary: ShiftSummary = {
    count: 0,
    cash: 0,
    cashCount: 0,
    transfer: 0,
    transferCount: 0,
    revenue: 0,
    pendingCount: 0,
    pendingAmount: 0,
    voidedCount: 0,
    failedCount: 0,
    cashRefunds: shift.cashRefunds ?? 0,
    expectedCash: shift.openingFloat,
  }
  for (const p of data.payments) {
    if (p.shiftId !== shift.id) continue
    if (p.status === 'PENDING') {
      summary.pendingCount += 1
      summary.pendingAmount += p.amount
    }
    if (p.status === 'VOIDED') summary.voidedCount += 1
    if (p.status === 'FAILED') summary.failedCount += 1
    if (p.status !== 'SUCCEEDED') continue
    summary.count += 1
    summary.revenue += p.amount
    if (p.method === 'CASH') {
      summary.cash += p.amount
      summary.cashCount += 1
    } else {
      summary.transfer += p.amount
      summary.transferCount += 1
    }
  }
  // Same formula as the server at closing: refunded deposit surplus left the drawer.
  summary.expectedCash += summary.cash - summary.cashRefunds
  return summary
}

export function unreadCount(data: CashierData, userId: string, now: number) {
  return countUnread(filterByRange(data.notifications, now, '3days'), userId)
}

export function pendingRequestCount(data: CashierData) {
  return data.requests.filter((r) => r.status === 'PENDING').length
}
