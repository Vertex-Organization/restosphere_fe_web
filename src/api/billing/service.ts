import { authenticatedRequest } from '../auth'
import { ApiError, withoutTechnicalIds } from '../client'
import { describeRejection } from '../kitchen/labels'
import { CashierError } from './types'
import type {
  Bill,
  BillDiscount,
  BillingConfig,
  BillStatus,
  CashierCommand,
  CashierData,
  CashierNotification,
  CashierNotificationKind,
  CashierPermission,
  CashierRequest,
  CashierShift,
  CashierStaff,
  CommandResult,
  DiscountMode,
  Payment,
  PaymentMethod,
  PendingDeposit,
  PaymentStatus,
  RequestStatus,
  RequestType,
  ScheduledShift,
} from './types'

export interface CashierService {
  /** Current billing state. Called on start and by polling. */
  load(): Promise<CashierData>
  /** Applies one command; rejects with CashierError (CONFLICT when the bill changed meanwhile). */
  execute(actor: CashierStaff, command: CashierCommand): Promise<CommandResult>
  /** Notifies when data changed elsewhere (another tab, push channel…). */
  subscribe(listener: () => void): () => void
}

const STATUS_CODES: Record<number, 'FORBIDDEN' | 'CONFLICT' | 'INVALID' | 'NOT_FOUND'> = {
  403: 'FORBIDDEN',
  409: 'CONFLICT',
  400: 'INVALID',
  404: 'NOT_FOUND',
}

/** Maps HTTP failures to CashierError; other errors (e.g. 401, 5xx) pass through unchanged. */
async function call<T>(request: Promise<T>): Promise<T> {
  try {
    return await request
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.status === 0) throw new CashierError('NETWORK', error.message)
      const code = STATUS_CODES[error.status]
      if (code) {
        const rejected = error.status === 400 || error.status === 409
        throw new CashierError(
          code,
          rejected ? describeRejection(error.detail, error.message) : error.message,
          error.field,
        )
      }
    }
    throw error
  }
}

const get = <T>(path: string) => call(authenticatedRequest<T>(path))
const send = <T>(method: 'POST' | 'PUT', path: string, body?: unknown) =>
  call(
    authenticatedRequest<T>(path, {
      method,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  )
const post = <T>(path: string, body?: unknown) => send<T>('POST', path, body)
const del = <T>(path: string) => call(authenticatedRequest<T>(path, { method: 'DELETE' }))
const id = encodeURIComponent

// --- Backend DTOs (Cashier*Response.java) -> types.ts -------------------------
// The backend serialises absent values as null; types.ts uses optional fields.

interface BillDto {
  id: string
  code: string
  sessionId: string
  representativeTableId?: string | null
  status: string
  version: number
  createdAt: string
  requestedAt?: string | null
  paidAt?: string | null
  discount?: {
    mode: string
    value: number
    code?: string | null
    reason?: string | null
    appliedBy?: string | null
    appliedAt?: string | null
  } | null
  deposit?: number | null
  outstanding?: number | null
  depositRefund?: number | null
  depositSurplusMethod?: 'REFUND_CASH' | 'VOLUNTARY' | null
  totals: Bill['totals']
  history?: Bill['history'] | null
}
interface PaymentDto {
  id: string
  code: string
  billId: string
  shiftId: string
  method: string
  status: string
  amount: number
  tendered?: number | null
  change?: number | null
  reservationId?: string | null
  transferContent?: string | null
  bankReference?: string | null
  proofImageUrl?: string | null
  checkoutUrl?: string | null
  qrCode?: string | null
  orderCode?: number | null
  verifiedBy?: string | null
  createdBy: string
  createdAt: string
  completedAt?: string | null
}
interface RequestDto {
  id: string
  code: string
  type: string
  status: string
  billId?: string | null
  targetType: string
  targetId: string
  payload?: string | null
  amount?: number | null
  paymentId?: string | null
  itemId?: string | null
  discount?: { mode: string; value: number; amount: number } | null
  reason?: string | null
  requestedBy: string
  requestedAt: string
  decidedBy?: string | null
  decidedAt?: string | null
  decisionNote?: string | null
}
interface ShiftDto {
  id: string
  code: string
  cashierId: string
  status: string
  openedAt: string
  openingFloat: number
  scheduledShiftId?: string | null
  closedAt?: string | null
  expectedCash?: number | null
  countedCash?: number | null
  closingNote?: string | null
}
interface NotificationDto {
  id: string
  kind: string
  title: string
  body: string
  at: string
  billId?: string | null
  requestId?: string | null
  readBy?: string[] | null
}
interface ConfigDto {
  restaurantName: string
  address?: string | null
  serviceChargeRate?: number | null
  taxRate?: number | null
  methods?: Record<string, boolean> | null
}
interface MeDto {
  id: string
  name: string
  username: string
  role: CashierStaff['role']
  position?: string | null
  permissions?: string[] | null
  discountLimitPercent: number
}

const REQUEST_TYPES: RequestType[] = [
  'DISCOUNT',
  'BILL_ADJUSTMENT',
  'PAYMENT_VOID',
  'MERGE_TABLE',
  'SPLIT_TABLE',
]
const PAYMENT_STATUSES: PaymentStatus[] = ['PENDING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'VOIDED']
const PAYMENT_METHODS: PaymentMethod[] = ['CASH', 'PAYOS', 'MANUAL_TRANSFER']
const REQUEST_STATUSES: RequestStatus[] = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN']
const BILL_STATUSES: BillStatus[] = ['UNPAID', 'PAID']

const mode = (value: string): DiscountMode => (value === 'AMOUNT' ? 'AMOUNT' : 'PERCENT')

function toBill(dto: BillDto): Bill {
  const status = BILL_STATUSES.find((value) => value === dto.status) ?? 'UNPAID'
  const discount: BillDiscount | undefined = dto.discount
    ? {
        mode: mode(dto.discount.mode),
        value: dto.discount.value,
        ...(dto.discount.code ? { code: dto.discount.code } : {}),
        reason: dto.discount.reason ?? '',
        appliedBy: dto.discount.appliedBy ?? '',
        appliedAt: dto.discount.appliedAt ?? dto.createdAt,
      }
    : undefined
  return {
    id: dto.id,
    code: dto.code,
    sessionId: dto.sessionId,
    ...(dto.representativeTableId ? { representativeTableId: dto.representativeTableId } : {}),
    status,
    version: dto.version,
    createdAt: dto.createdAt,
    ...(dto.requestedAt ? { requestedAt: dto.requestedAt } : {}),
    ...(dto.paidAt ? { paidAt: dto.paidAt } : {}),
    ...(discount ? { discount } : {}),
    ...(dto.deposit ? { deposit: dto.deposit } : {}),
    ...(dto.outstanding != null ? { outstanding: dto.outstanding } : {}),
    ...(dto.depositRefund ? { depositRefund: dto.depositRefund } : {}),
    ...(dto.depositSurplusMethod ? { depositSurplusMethod: dto.depositSurplusMethod } : {}),
    totals: dto.totals,
    history: (dto.history ?? []).map((event) => ({
      ...event,
      text: withoutTechnicalIds(event.text),
    })),
  }
}

function toPayment(dto: PaymentDto): Payment {
  return {
    id: dto.id,
    code: dto.code,
    billId: dto.billId,
    shiftId: dto.shiftId,
    method: PAYMENT_METHODS.find((value) => value === dto.method) ?? 'CASH',
    status: PAYMENT_STATUSES.find((value) => value === dto.status) ?? 'PENDING',
    amount: dto.amount,
    ...(dto.tendered != null ? { tendered: dto.tendered } : {}),
    ...(dto.change != null ? { change: dto.change } : {}),
    ...(dto.reservationId ? { reservationId: dto.reservationId } : {}),
    ...(dto.transferContent ? { transferContent: dto.transferContent } : {}),
    ...(dto.bankReference ? { bankReference: dto.bankReference } : {}),
    ...(dto.proofImageUrl ? { proofImageUrl: dto.proofImageUrl } : {}),
    ...(dto.checkoutUrl ? { checkoutUrl: dto.checkoutUrl } : {}),
    ...(dto.qrCode ? { qrCode: dto.qrCode } : {}),
    ...(dto.orderCode != null ? { orderCode: dto.orderCode } : {}),
    ...(dto.verifiedBy ? { verifiedBy: dto.verifiedBy } : {}),
    createdBy: dto.createdBy,
    createdAt: dto.createdAt,
    ...(dto.completedAt ? { completedAt: dto.completedAt } : {}),
  }
}

/** Request types without a cashier UI counterpart (CANCEL_ITEM, RESERVATION, MENU_STATUS) are dropped. */
function toRequest(dto: RequestDto): CashierRequest | null {
  const type = REQUEST_TYPES.find((value) => value === dto.type)
  const status = REQUEST_STATUSES.find((value) => value === dto.status)
  const tableChange = type === 'MERGE_TABLE' || type === 'SPLIT_TABLE'
  if (!type || !status || (!dto.billId && !tableChange)) return null
  return {
    id: dto.id,
    code: dto.code,
    type,
    status,
    billId: dto.billId ?? '',
    targetType:
      dto.targetType === 'PAYMENT' ||
      dto.targetType === 'ORDER_ITEM' ||
      dto.targetType === 'TABLE_SESSION'
        ? dto.targetType
        : 'BILL',
    targetId: dto.targetId,
    amount: dto.amount ?? 0,
    ...(dto.paymentId ? { paymentId: dto.paymentId } : {}),
    ...(dto.itemId ? { itemId: dto.itemId } : {}),
    ...(dto.payload ? { payload: dto.payload } : {}),
    ...(dto.discount ? { discount: { ...dto.discount, mode: mode(dto.discount.mode) } } : {}),
    reason: dto.reason ?? '',
    requestedBy: dto.requestedBy,
    requestedAt: dto.requestedAt,
    ...(dto.decidedBy ? { decidedBy: dto.decidedBy } : {}),
    ...(dto.decidedAt ? { decidedAt: dto.decidedAt } : {}),
    ...(dto.decisionNote ? { decisionNote: dto.decisionNote } : {}),
  }
}

function toShift(dto: ShiftDto): CashierShift {
  return {
    id: dto.id,
    code: dto.code,
    cashierId: dto.cashierId,
    status: dto.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
    openedAt: dto.openedAt,
    openingFloat: dto.openingFloat,
    ...(dto.scheduledShiftId ? { scheduledShiftId: dto.scheduledShiftId } : {}),
    ...(dto.closedAt ? { closedAt: dto.closedAt } : {}),
    ...(dto.expectedCash != null ? { expectedCash: dto.expectedCash } : {}),
    ...(dto.countedCash != null ? { countedCash: dto.countedCash } : {}),
    ...(dto.closingNote ? { closingNote: dto.closingNote } : {}),
  }
}

function toNotification(dto: NotificationDto): CashierNotification {
  return {
    id: dto.id,
    kind: dto.kind as CashierNotificationKind,
    title: withoutTechnicalIds(dto.title),
    body: withoutTechnicalIds(dto.body),
    at: dto.at,
    ...(dto.billId ? { billId: dto.billId } : {}),
    ...(dto.requestId ? { requestId: dto.requestId } : {}),
    readBy: dto.readBy ?? [],
  }
}

function toConfig(dto: ConfigDto, base: BillingConfig): BillingConfig {
  return {
    ...base,
    restaurantName: dto.restaurantName,
    ...(dto.address ? { address: dto.address } : {}),
    serviceChargeRate: dto.serviceChargeRate ?? null,
    taxRate: dto.taxRate ?? null,
    methods: { ...base.methods, ...(dto.methods ?? {}) },
  }
}

/** Overlays the signed-in user (GET me) on the snapshot staff list. */
function mergeStaff(staff: CashierStaff[], me: MeDto): CashierStaff[] {
  const current = staff.find((member) => member.id === me.id)
  const merged: CashierStaff = {
    id: me.id,
    name: me.name,
    username: me.username,
    role: me.role,
    position: me.position ?? current?.position ?? '',
    permissions: me.permissions
      ? (me.permissions as CashierPermission[])
      : (current?.permissions ?? []),
    discountLimitPercent: me.discountLimitPercent,
  }
  return current
    ? staff.map((member) => (member.id === me.id ? merged : member))
    : [...staff, merged]
}

async function load(): Promise<CashierData> {
  const [
    snapshot,
    bills,
    payments,
    shifts,
    scheduled,
    requests,
    notifications,
    config,
    me,
    deposits,
  ] = await Promise.all([
    get<CashierData>('workspaces/cashier'),
    get<BillDto[] | null>('cashier/bills'),
    get<PaymentDto[] | null>('cashier/payments'),
    get<ShiftDto[] | null>('cashier/shifts'),
    get<ScheduledShift[] | null>('cashier/scheduled-shifts'),
    get<RequestDto[] | null>('cashier/requests'),
    get<NotificationDto[] | null>('cashier/notifications'),
    get<ConfigDto>('cashier/config'),
    get<MeDto>('cashier/me'),
    get<PendingDeposit[] | null>('cashier/deposits/pending'),
  ])
  return {
    ...snapshot,
    bills: (bills ?? []).map(toBill),
    payments: (payments ?? []).map(toPayment),
    shifts: (shifts ?? []).map(toShift),
    scheduledShifts: scheduled ?? [],
    requests: (requests ?? []).flatMap((dto) => toRequest(dto) ?? []),
    notifications: (notifications ?? []).map(toNotification),
    pendingDeposits: deposits ?? [],
    config: toConfig(config, snapshot.config),
    staff: mergeStaff(snapshot.staff, me),
  }
}

export const cashierService: CashierService = {
  load,
  async execute(_actor, command) {
    let summary: string
    let ref: string | undefined
    switch (command.type) {
      case 'remove-discount':
        await del(`cashier/bills/${id(command.billId)}/discount?billVersion=${command.billVersion}`)
        summary = 'Đã bỏ giảm giá'
        break
      case 'request-discount':
        await post(`cashier/bills/${id(command.billId)}/discount-requests`, {
          billVersion: command.billVersion,
          discount: { mode: command.mode, value: command.value, reason: command.reason },
        })
        ref = command.billId
        summary = 'Đã gửi yêu cầu giảm giá cho quản lý'
        break
      case 'apply-discount-code':
        await post(`cashier/bills/${id(command.billId)}/discount-code`, {
          code: command.code,
          ...(command.phone ? { phone: command.phone } : {}),
          billVersion: command.billVersion,
        })
        ref = command.billId
        summary = `Đã áp mã ${command.code}`
        break
      case 'request-void':
        await post(`cashier/payments/${id(command.paymentId)}/void-requests`, {
          reason: command.reason,
        })
        ref = command.paymentId
        summary = 'Đã gửi yêu cầu hủy giao dịch cho quản lý'
        break
      case 'withdraw-request':
        await post(`cashier/requests/${id(command.requestId)}/withdraw`)
        ref = command.requestId
        summary = 'Đã rút yêu cầu'
        break
      case 'decide-table-change':
        await post(`cashier/requests/${id(command.requestId)}/decision`, {
          approve: command.approve,
          ...(command.reason ? { reason: command.reason } : {}),
        })
        ref = command.requestId
        summary = command.approve ? 'Đã duyệt yêu cầu' : 'Đã từ chối yêu cầu'
        break
      case 'pay-cash':
        ref = (
          await post<{ id: string }>(`cashier/bills/${id(command.billId)}/payments/cash`, {
            billVersion: command.billVersion,
            amount: command.amount,
            tendered: command.tendered,
            idempotencyKey: command.idempotencyKey,
          })
        ).id
        summary = 'Đã ghi nhận thanh toán tiền mặt'
        break
      case 'create-payos-link':
        ref = (
          await post<{ id: string }>(`cashier/bills/${id(command.billId)}/payos-link`, {
            billVersion: command.billVersion,
          })
        ).id
        summary = 'Đã tạo mã QR payOS'
        break
      case 'close-zero':
        await post(`cashier/bills/${id(command.billId)}/close-zero`, {
          billVersion: command.billVersion,
          ...(command.surplus ? { surplus: command.surplus } : {}),
        })
        ref = command.billId
        summary = 'Đã đóng hóa đơn 0đ'
        break
      case 'refresh-payment':
        await post(`payments/${id(command.paymentId)}/refresh`)
        ref = command.paymentId
        summary = 'Đã kiểm tra lại với payOS'
        break
      case 'cancel-payos-link':
        await post(`cashier/bills/${id(command.billId)}/payos-link/cancel`)
        ref = command.billId
        summary = 'Đã hủy mã QR payOS'
        break
      case 'deposit-cash':
        ref = (
          await post<{ id: string }>(
            `cashier/reservations/${id(command.reservationId)}/deposit/cash`,
            {
              tendered: command.tendered,
              idempotencyKey: command.idempotencyKey,
            },
          )
        ).id
        summary = 'Đã thu cọc tiền mặt'
        break
      case 'open-shift':
        ref = (
          await post<{ id: string }>('cashier/shifts/open', {
            openingFloat: command.openingFloat,
            ...(command.scheduledShiftId ? { scheduledShiftId: command.scheduledShiftId } : {}),
          })
        ).id
        summary = 'Đã mở ca'
        break
      case 'close-shift':
        await post(`cashier/shifts/${id(command.shiftId)}/close`, {
          countedCash: command.countedCash,
          note: command.note,
        })
        ref = command.shiftId
        summary = 'Đã đóng ca'
        break
      default:
        await post('cashier/notifications/read', command.ids ? { ids: command.ids } : {})
        summary = 'Đã đánh dấu đã đọc'
    }
    return { data: await load(), summary, ...(ref ? { ref } : {}) }
  },
  subscribe: () => () => {},
}
