import { PAYMENT_STATUS_LABEL } from './labels'
import { computeTotals, formatVnd, isMoney, MAX_AMOUNT } from './money'
import {
  billView,
  discountBlock,
  hasPermission,
  openShiftOf,
  paymentBlock,
  sessionItems,
  shiftSummary,
  succeededTotal,
  type BillView,
} from './selectors'
import {
  CashierError,
  type Bill,
  type CashierCommand,
  type CashierData,
  type CashierPermission,
  type CashierStaff,
  type CommandResult,
  type OutboxKind,
  type Payment,
} from './types'

// Pure business rules. The mock service runs them locally as if it were the
// backend; once real billing endpoints exist the backend becomes the
// authority (and must re-check totals itself) and these rules only decide
// which actions the UI offers.

export function cloneData(data: CashierData): CashierData {
  return JSON.parse(JSON.stringify(data)) as CashierData
}

export function makeId(data: CashierData, prefix: string) {
  data.nextId += 1
  return `${prefix}${data.nextId}`
}

export const pad = (n: number, size: number) => String(n).padStart(size, '0')

export function nextCode(data: CashierData, kind: keyof CashierData['counters']) {
  data.counters[kind] += 1
  const n = data.counters[kind]
  switch (kind) {
    case 'bill':
      return `HD${pad(n, 4)}`
    case 'payment':
      return `GD${pad(n, 4)}`
    case 'request':
      return `YC-${pad(n, 3)}`
    case 'shift':
      return `CA-${pad(n, 3)}`
    case 'order':
      return `K${pad(n, 3)}`
  }
}

export function tableCodeOf(data: CashierData, bill: Bill) {
  const session = data.sessions.find((s) => s.id === bill.sessionId)
  return data.tables.find((t) => t.id === session?.tableId)?.code ?? '—'
}

export function recompute(data: CashierData, bill: Bill, at: string) {
  const previousTotal = bill.totals.total
  bill.totals = computeTotals(sessionItems(data, bill.sessionId), bill.discount, data.config)
  if (bill.status === 'PAYMENT_REQUESTED' && bill.totals.total !== previousTotal) {
    const session = data.sessions.find((s) => s.id === bill.sessionId)
    outbox(data, at, {
      kind: 'BILL_UPDATED',
      audience: 'WAITER',
      staffId: session?.waiterId,
      title: `Hóa đơn Bàn ${tableCodeOf(data, bill)} đã cập nhật`,
      body: `${bill.code} · Tổng mới: ${formatVnd(bill.totals.total)}`,
    })
  }
}

export function touch(bill: Bill, at: string, by: string, text: string) {
  bill.version += 1
  bill.history.push({ at, by, text })
}

export function outbox(
  data: CashierData,
  at: string,
  message: {
    kind: OutboxKind
    audience: CashierStaff['role']
    staffId?: string
    title: string
    body: string
  },
) {
  data.outbox.unshift({ id: makeId(data, 'out'), at, ...message })
}

/** Marks the bill PAID once verified payments cover the total. The table is not
 * touched: it stays occupied until the waiter confirms the guests left. */
export function settleIfPaid(data: CashierData, bill: Bill, at: string, by: string) {
  const paid = succeededTotal(data.payments.filter((p) => p.billId === bill.id))
  if (bill.status === 'PAID' || paid < bill.totals.total) return false
  bill.status = 'PAID'
  bill.paidAt = at
  bill.history.push({ at, by, text: `Đã thanh toán đủ ${formatVnd(bill.totals.total)}` })
  const session = data.sessions.find((s) => s.id === bill.sessionId)
  outbox(data, at, {
    kind: 'PAYMENT',
    audience: 'WAITER',
    staffId: session?.waiterId,
    title: `Bàn ${tableCodeOf(data, bill)} đã thanh toán`,
    body: `${bill.code} · ${formatVnd(bill.totals.total)} · Xác nhận khách rời khi khách ra về.`,
  })
  return true
}

function managers(data: CashierData) {
  return data.staff.filter((s) => s.role === 'MANAGER')
}

function requirePermission(
  actor: CashierStaff,
  permission: CashierPermission,
  message = 'Bạn không có quyền thực hiện thao tác này.',
) {
  if (!hasPermission(actor, permission)) throw new CashierError('FORBIDDEN', message)
}

function findView(data: CashierData, billId: string): BillView {
  const view = billView(data, billId)
  if (!view) throw new CashierError('NOT_FOUND', 'Không tìm thấy hóa đơn.')
  return view
}

function checkVersion(bill: Bill, version: number) {
  if (bill.version !== version) {
    throw new CashierError(
      'CONFLICT',
      `Hóa đơn ${bill.code} vừa được cập nhật ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
    )
  }
}

export function cleanText(text: string, label: string, min = 5, max = 200) {
  const value = text.trim().replace(/\s+/g, ' ')
  if (value.length < min) throw new CashierError('INVALID', `${label} cần ít nhất ${min} ký tự.`)
  if (value.length > max) throw new CashierError('INVALID', `${label} tối đa ${max} ký tự.`)
  return value
}

function finish(data: CashierData, summary: string, ref?: string): CommandResult {
  data.revision += 1
  return { data, summary, ref }
}

function checkAmount(view: BillView, amount: number) {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw new CashierError('INVALID', 'Số tiền thu phải lớn hơn 0.')
  if (amount > view.remaining) {
    throw new CashierError(
      'INVALID',
      `Số tiền thu không được lớn hơn số còn lại (${formatVnd(view.remaining)}).`,
    )
  }
}

function requirePayable(data: CashierData, view: BillView, actor: CashierStaff) {
  const block = paymentBlock(data, view, actor)
  if (!block) return openShiftOf(data, actor.id)!
  const code =
    block.code === 'PAID' || block.code === 'TRANSFER_PENDING' || block.code === 'REQUEST_PENDING'
      ? 'CONFLICT'
      : block.code === 'NO_PERMISSION'
        ? 'FORBIDDEN'
        : 'INVALID'
  throw new CashierError(code, block.text)
}

function findPayment(data: CashierData, paymentId: string): Payment {
  const payment = data.payments.find((p) => p.id === paymentId)
  if (!payment) throw new CashierError('NOT_FOUND', 'Không tìm thấy giao dịch.')
  return payment
}

function pendingPayos(data: CashierData, paymentId: string) {
  const payment = findPayment(data, paymentId)
  if (payment.method !== 'PAYOS')
    throw new CashierError('INVALID', 'Chỉ kiểm tra lại được thanh toán payOS.')
  if (payment.status !== 'PENDING') {
    throw new CashierError(
      'CONFLICT',
      `Giao dịch ${payment.code} đã ở trạng thái ${PAYMENT_STATUS_LABEL[payment.status]}.`,
    )
  }
  const bill = data.bills.find((b) => b.id === payment.billId)
  if (!bill) throw new CashierError('NOT_FOUND', 'Không tìm thấy hóa đơn của giao dịch.')
  return { payment, bill }
}

export function applyCashierCommand(
  current: CashierData,
  actorId: string,
  command: CashierCommand,
  now: Date,
): CommandResult {
  const data = cloneData(current)
  // Permissions come from the stored account, never from what the client sends.
  const actor = data.staff.find((s) => s.id === actorId)
  if (!actor || actor.role !== 'CASHIER') {
    throw new CashierError('FORBIDDEN', 'Tài khoản không có quyền thao tác ở quầy thu ngân.')
  }
  const at = now.toISOString()

  switch (command.type) {
    case 'remove-discount': {
      requirePermission(actor, 'bills.prepare')
      const view = findView(data, command.billId)
      checkVersion(view.bill, command.billVersion)
      if (!view.bill.discount) throw new CashierError('CONFLICT', 'Hóa đơn không có giảm giá.')
      const block = discountBlock(view, actor)
      if (block) throw new CashierError('INVALID', block)
      const bill = view.bill
      delete bill.discount
      recompute(data, bill, at)
      touch(bill, at, actor.id, 'Gỡ giảm giá')
      return finish(data, `Đã gỡ giảm giá ${bill.code} · Tổng ${formatVnd(bill.totals.total)}`)
    }

    case 'return-payment-request': {
      requirePermission(actor, 'bills.prepare')
      const view = findView(data, command.billId)
      checkVersion(view.bill, command.billVersion)
      if (view.bill.status !== 'PAYMENT_REQUESTED')
        throw new CashierError('CONFLICT', 'Chỉ trả lại yêu cầu khi hóa đơn đang chờ thanh toán.')
      if (view.payments.some((p) => p.status === 'PENDING' || p.status === 'SUCCEEDED'))
        throw new CashierError('CONFLICT', 'Hóa đơn có giao dịch đang xử lý hoặc đã thu tiền.')
      const reason = cleanText(command.reason, 'Lý do trả lại yêu cầu', 5)
      view.bill.status = 'UNPAID'
      touch(view.bill, at, actor.id, `Thu ngân trả lại yêu cầu thanh toán: ${reason}`)
      const session = data.sessions.find((s) => s.id === view.bill.sessionId)
      outbox(data, at, {
        kind: 'PAYMENT_RETURNED',
        audience: 'WAITER',
        staffId: session?.waiterId,
        title: `Thu ngân trả lại yêu cầu thanh toán · Bàn ${view.table.code}`,
        body: `${view.bill.code} · ${reason}`,
      })
      return finish(
        data,
        `Đã trả lại yêu cầu thanh toán cho phục vụ · Bàn ${view.table.code}`,
        view.bill.id,
      )
    }

    case 'withdraw-request': {
      const request = data.requests.find((r) => r.id === command.requestId)
      if (!request) throw new CashierError('NOT_FOUND', 'Không tìm thấy yêu cầu.')
      if (request.requestedBy !== actor.id)
        throw new CashierError('FORBIDDEN', 'Chỉ người gửi mới rút được yêu cầu.')
      if (request.status !== 'PENDING')
        throw new CashierError('CONFLICT', `${request.code} đã được xử lý.`)
      request.status = 'WITHDRAWN'
      request.decidedAt = at
      request.decidedBy = actor.id
      const bill = data.bills.find((b) => b.id === request.billId)
      if (bill) touch(bill, at, actor.id, `Rút ${request.code}`)
      for (const manager of managers(data)) {
        outbox(data, at, {
          kind: 'REQUEST_WITHDRAWN',
          audience: manager.role,
          staffId: manager.id,
          title: `${request.code} đã được rút`,
          body: `${actor.name} đã rút yêu cầu.`,
        })
      }
      return finish(data, `Đã rút ${request.code}`, request.id)
    }

    case 'pay-cash': {
      // A retried submit (lost response, double click in two tabs) returns the
      // payment already recorded under this key instead of charging again.
      const done = data.processedKeys[command.idempotencyKey]
      if (done)
        return { data: current, summary: 'Giao dịch này đã được ghi nhận trước đó.', ref: done }
      if (!/^[\w-]{8,64}$/.test(command.idempotencyKey))
        throw new CashierError('INVALID', 'Thiếu mã chống trùng giao dịch.')

      if (!data.config.methods.CASH)
        throw new CashierError('INVALID', 'Nhà hàng chưa bật thanh toán tiền mặt.')
      requirePermission(actor, 'payments.create', 'Tài khoản không có quyền thu tiền.')
      const view = findView(data, command.billId)
      checkVersion(view.bill, command.billVersion)
      const shift = requirePayable(data, view, actor)
      checkAmount(view, command.amount)

      const payment: Payment = {
        id: makeId(data, 'pay'),
        code: nextCode(data, 'payment'),
        billId: view.bill.id,
        shiftId: shift.id,
        method: 'CASH',
        status: 'SUCCEEDED',
        amount: command.amount,
        createdBy: actor.id,
        createdAt: at,
        completedAt: at,
      }
      if (!isMoney(command.tendered) || command.tendered > MAX_AMOUNT)
        throw new CashierError('INVALID', 'Số tiền khách đưa không hợp lệ.')
      if (command.tendered < command.amount) {
        throw new CashierError(
          'INVALID',
          `Khách đưa ${formatVnd(command.tendered)}, thấp hơn số cần thu ${formatVnd(command.amount)}.`,
        )
      }
      payment.tendered = command.tendered
      payment.change = command.tendered - command.amount
      data.payments.push(payment)
      data.processedKeys[command.idempotencyKey] = payment.id

      const bill = view.bill
      touch(bill, at, actor.id, `Thu tiền mặt ${formatVnd(payment.amount)} (${payment.code})`)
      const settled = settleIfPaid(data, bill, at, actor.id)
      const change = payment.change ? ` · Trả lại ${formatVnd(payment.change)}` : ''
      return finish(
        data,
        `Đã thu ${formatVnd(payment.amount)} tiền mặt · ${bill.code}${change}${settled ? ' · Đã thanh toán đủ' : ''}`,
        payment.id,
      )
    }

    case 'create-payos-link': {
      requirePermission(actor, 'payments.create', 'Tài khoản không có quyền thu tiền.')
      if (!data.config.methods.PAYOS)
        throw new CashierError('INVALID', 'payOS chưa được bật trên máy chủ.')
      const view = findView(data, command.billId)
      checkVersion(view.bill, command.billVersion)
      const shift = requirePayable(data, view, actor)
      const live = data.payments.find(
        (p) =>
          p.billId === view.bill.id &&
          p.method === 'PAYOS' &&
          p.status === 'PENDING' &&
          p.amount === view.remaining,
      )
      if (live) return finish(data, `Dùng lại mã QR ${live.code}`, live.id)
      for (const p of data.payments) {
        if (p.billId === view.bill.id && p.method === 'PAYOS' && p.status === 'PENDING')
          p.status = 'CANCELLED'
      }
      const payment: Payment = {
        id: makeId(data, 'pay'),
        code: nextCode(data, 'payment'),
        billId: view.bill.id,
        shiftId: shift.id,
        method: 'PAYOS',
        status: 'PENDING',
        amount: view.remaining,
        createdBy: actor.id,
        createdAt: at,
        orderCode: data.nextId,
        checkoutUrl: `https://pay.payos.vn/fake/${data.nextId}`,
        qrCode: `FAKE-QR-${data.nextId}`,
      }
      data.payments.push(payment)
      touch(view.bill, at, actor.id, `Tạo QR payOS ${formatVnd(payment.amount)} (${payment.code})`)
      return finish(data, `Đã tạo QR payOS ${formatVnd(payment.amount)}`, payment.id)
    }

    case 'close-zero': {
      requirePermission(actor, 'payments.create', 'Tài khoản không có quyền thu tiền.')
      const view = findView(data, command.billId)
      checkVersion(view.bill, command.billVersion)
      const block = paymentBlock(data, view, actor)
      if (block && block.code !== 'NOTHING_DUE') requirePayable(data, view, actor)
      if (view.bill.status === 'PAID' || view.remaining !== 0)
        throw new CashierError('INVALID', 'Chỉ đóng hóa đơn khi số còn phải thu bằng 0đ.')
      touch(view.bill, at, actor.id, 'Đóng hóa đơn 0đ, không cần thu tiền')
      settleIfPaid(data, view.bill, at, actor.id)
      return finish(data, `Đã đóng hóa đơn ${view.bill.code} · 0đ`, view.bill.id)
    }

    case 'refresh-payment': {
      const { payment } = pendingPayos(data, command.paymentId)
      return finish(data, `${payment.code} vẫn đang chờ khách thanh toán`, payment.id)
    }

    case 'cancel-payos-link': {
      requirePermission(actor, 'payments.create', 'Tài khoản không có quyền thu tiền.')
      const view = findView(data, command.billId)
      const pending = data.payments.filter(
        (p) => p.billId === view.bill.id && p.method === 'PAYOS' && p.status === 'PENDING',
      )
      if (view.bill.status === 'PAID' || !pending.length)
        throw new CashierError('CONFLICT', 'Hóa đơn không có mã QR payOS đang chờ thanh toán.')
      for (const p of pending) p.status = 'CANCELLED'
      touch(view.bill, at, actor.id, `Hủy QR payOS (${pending[0].code})`)
      return finish(data, 'Đã hủy mã QR payOS', pending[0].id)
    }

    case 'decide-table-change':
      throw new CashierError('INVALID', 'Ghép/tách bàn chỉ duyệt được qua máy chủ.')

    case 'request-discount':
      throw new CashierError('INVALID', 'Yêu cầu giảm giá chỉ gửi được qua máy chủ.')

    case 'apply-discount-code':
      throw new CashierError('INVALID', 'Mã giảm giá chỉ áp dụng được qua máy chủ.')

    case 'deposit-cash':
      throw new CashierError('INVALID', 'Thu cọc chỉ thực hiện được qua máy chủ.')

    case 'open-shift': {
      requirePermission(actor, 'shifts.manage', 'Bạn không có quyền mở ca.')
      const existing = openShiftOf(data, actor.id)
      if (existing) throw new CashierError('CONFLICT', `Bạn đang có ca ${existing.code} mở.`)
      if (!isMoney(command.openingFloat) || command.openingFloat > MAX_AMOUNT)
        throw new CashierError('INVALID', 'Tiền đầu ca không hợp lệ.')
      const scheduled = command.scheduledShiftId
        ? data.scheduledShifts.find((s) => s.id === command.scheduledShiftId)
        : undefined
      if (command.scheduledShiftId && (!scheduled || scheduled.cashierId !== actor.id))
        throw new CashierError('INVALID', 'Ca được chọn không thuộc lịch của bạn.')
      const shift = {
        id: makeId(data, 'sh'),
        code: nextCode(data, 'shift'),
        cashierId: actor.id,
        status: 'OPEN' as const,
        openedAt: at,
        openingFloat: command.openingFloat,
        scheduledShiftId: scheduled?.id,
      }
      data.shifts.unshift(shift)
      return finish(
        data,
        `Đã mở ca ${shift.code} · Tiền đầu ca ${formatVnd(shift.openingFloat)}`,
        shift.id,
      )
    }

    case 'close-shift': {
      requirePermission(actor, 'shifts.manage', 'Bạn không có quyền đóng ca.')
      const shift = data.shifts.find((s) => s.id === command.shiftId)
      if (!shift) throw new CashierError('NOT_FOUND', 'Không tìm thấy ca.')
      if (shift.cashierId !== actor.id)
        throw new CashierError('FORBIDDEN', 'Chỉ thu ngân của ca mới được đóng ca.')
      if (shift.status !== 'OPEN') throw new CashierError('CONFLICT', `Ca ${shift.code} đã đóng.`)
      const summary = shiftSummary(data, shift)
      if (summary.pendingCount) {
        throw new CashierError(
          'INVALID',
          `Còn ${summary.pendingCount} chuyển khoản đang chờ trong ca. Xác nhận hoặc hủy trước khi đóng ca.`,
        )
      }
      if (!isMoney(command.countedCash) || command.countedCash > MAX_AMOUNT)
        throw new CashierError('INVALID', 'Nhập số tiền mặt kiểm đếm.')
      const variance = command.countedCash - summary.expectedCash
      const note = command.note.trim()
      if (variance !== 0 && note.length < 5)
        throw new CashierError(
          'INVALID',
          'Có chênh lệch tiền mặt: ghi chú lý do (ít nhất 5 ký tự).',
        )
      shift.status = 'CLOSED'
      shift.closedAt = at
      shift.expectedCash = summary.expectedCash
      shift.countedCash = command.countedCash
      if (note) shift.closingNote = note.slice(0, 300)
      for (const manager of managers(data)) {
        outbox(data, at, {
          kind: 'CASHIER_SHIFT_CLOSED',
          audience: manager.role,
          staffId: manager.id,
          title: `${actor.name} đã đóng ca ${shift.code}`,
          body: `Doanh thu ${formatVnd(summary.revenue)} · Tiền mặt dự kiến ${formatVnd(summary.expectedCash)} · Kiểm đếm ${formatVnd(command.countedCash)}`,
        })
      }
      const diff =
        variance === 0
          ? 'khớp tiền mặt'
          : `${variance > 0 ? 'thừa' : 'thiếu'} ${formatVnd(Math.abs(variance))}`
      return finish(data, `Đã đóng ca ${shift.code} · ${diff}`, shift.id)
    }

    case 'read-notifications': {
      const ids = command.ids
      let changed = 0
      for (const notification of data.notifications) {
        if (ids && !ids.includes(notification.id)) continue
        if (notification.readBy.includes(actor.id)) continue
        notification.readBy.push(actor.id)
        changed += 1
      }
      return finish(data, !ids && changed ? `Đã đánh dấu ${changed} thông báo là đã đọc` : '')
    }

    default:
      // Approving requests, freeing tables or serving dishes belong to other roles.
      throw new CashierError('FORBIDDEN', 'Thao tác này không thuộc quyền của Thu ngân.')
  }
}
