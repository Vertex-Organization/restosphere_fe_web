import { useState } from 'react'
import { METHOD_LABEL, REQUEST_TYPE_LABEL } from '../../../api/billing/labels'
import { formatVnd } from '../../../api/billing/money'
import {
  hasPermission,
  billTableTitle,
  billView,
  shiftsEnabled,
  staffName,
  voidRequestBlock,
} from '../../../api/billing/selectors'
import type { Payment } from '../../../api/billing/types'
import { Icon } from '../../../components/billing/Icon'
import { PaymentStatusBadge, RequestStatusBadge } from '../../../components/billing/ui'
import { formatDate, formatTime } from '../../../components/kitchen/format'
import { KitchenLink as Link } from '../../../components/kitchen/KitchenLink'
import { useCashierSnapshot } from '../../../hooks/billing/cashierDataContext'
import { cashierPaths } from '../../../routes/cashierRouter'

const when = (iso?: string) => (iso ? `${formatTime(iso)} · ${formatDate(iso)}` : '—')

/** A cash payment taken by mistake: the cashier asks, the manager decides. */
function VoidRequestForm({ payment }: { payment: Payment }) {
  const { data, user, run, isPending } = useCashierSnapshot()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const busy = isPending(`void:${payment.id}`)
  const block = voidRequestBlock(data, payment, user)
  if (block)
    return payment.method === 'CASH' && payment.status === 'SUCCEEDED' ? (
      <p className="k-hint">{block}</p>
    ) : null

  const send = async () => {
    if (busy) return
    if (reason.trim().length < 5) return setError('Nhập lý do hủy, ít nhất 5 ký tự.')
    const outcome = await run(
      { type: 'request-void', paymentId: payment.id, reason: reason.trim() },
      [`void:${payment.id}`],
    )
    if (!outcome) return
    if (outcome.ok) {
      setOpen(false)
      setReason('')
      setError('')
      return
    }
    setError(outcome.error)
  }

  if (!open)
    return (
      <button type="button" className="k-btn k-btn--outline" onClick={() => setOpen(true)}>
        Xin hủy giao dịch
      </button>
    )
  return (
    <fieldset className="c-discount-request">
      <legend className="k-label">Xin quản lý hủy giao dịch</legend>
      <p className="k-hint">
        Chỉ hủy được khi bàn chưa dọn và ca còn mở. Quản lý duyệt thì hóa đơn mở lại để thu lại.
      </p>
      <label className="k-field">
        <span className="k-label">Lý do</span>
        <input
          className="k-input"
          maxLength={1000}
          value={reason}
          disabled={busy}
          onChange={(e) => {
            setReason(e.target.value)
            setError('')
          }}
        />
      </label>
      {error && (
        <p className="k-hint" role="alert">
          {error}
        </p>
      )}
      <div className="c-discount-row">
        <button type="button" className="k-btn" disabled={busy} onClick={() => setOpen(false)}>
          Quay lại
        </button>
        <button
          type="button"
          className="k-btn k-btn--primary"
          disabled={busy}
          aria-busy={busy}
          onClick={() => void send()}
        >
          {busy ? 'Đang gửi…' : 'Gửi yêu cầu'}
        </button>
      </div>
    </fieldset>
  )
}
export default function CashierTransactionPage({ id }: { id: string }) {
  const { data, user } = useCashierSnapshot()
  const payment = data.payments.find((p) => p.id === id)

  if (!hasPermission(user, 'transactions.view')) {
    return (
      <div className="k-state">
        <p className="k-state-title">Bạn không có quyền xem giao dịch.</p>
      </div>
    )
  }
  if (!payment) {
    return (
      <div className="k-state">
        <p className="k-state-title">Không tìm thấy giao dịch</p>
        <Link to={cashierPaths.transactions} className="k-btn k-btn--primary">
          Về lịch sử giao dịch
        </Link>
      </div>
    )
  }

  const bill = data.bills.find((b) => b.id === payment.billId)
  const view = bill ? billView(data, bill.id) : null
  const shift = data.shifts.find((s) => s.id === payment.shiftId)
  const requests = data.requests.filter((r) => r.paymentId === payment.id)

  return (
    <div className="k-page k-page--narrow">
      <div className="k-page-head">
        <Link to={cashierPaths.transactions} className="k-back">
          <Icon name="chevronLeft" />
          Lịch sử giao dịch
        </Link>
        <div className="k-page-heading">
          <h2 className="k-h2">Chi tiết giao dịch</h2>
          <PaymentStatusBadge status={payment.status} />
        </div>
        <div className="k-page-actions">
          {bill &&
            hasPermission(user, bill.status === 'PAID' ? 'receipts.print' : 'bills.prepare') && (
              <Link to={cashierPaths.receipt(bill.id)} className="k-btn">
                <Icon name="printer" />
                Hóa đơn in
              </Link>
            )}
        </div>
      </div>

      <section className="k-panel">
        <div className="c-tx-amount">
          <span>{METHOD_LABEL[payment.method]}</span>
          <b>{formatVnd(payment.amount)}</b>
        </div>
        <dl className="k-dl c-dl-ids">
          <dt>Hóa đơn</dt>
          <dd>
            {bill ? (
              <Link to={cashierPaths.bill(bill.id)} className="k-link">
                {bill.code}
              </Link>
            ) : (
              '—'
            )}
          </dd>
          <dt>Bàn</dt>
          <dd>{view ? `${billTableTitle(view)} · ${view.representative.area}` : '—'}</dd>
          <dt>Tạo lúc</dt>
          <dd>{when(payment.createdAt)}</dd>
          <dt>Hoàn tất</dt>
          <dd>{when(payment.completedAt)}</dd>
          <dt>Thu ngân</dt>
          <dd>{staffName(data, payment.createdBy)}</dd>
          {shiftsEnabled(data) && (
            <>
              <dt>Ca</dt>
              <dd>{shift ? `Từ ${when(shift.openedAt)}` : '—'}</dd>
            </>
          )}
          {payment.method === 'CASH' && (
            <>
              <dt>Khách đưa</dt>
              <dd>{formatVnd(payment.tendered ?? payment.amount)}</dd>
              <dt>Tiền thừa</dt>
              <dd>{formatVnd(payment.change ?? 0)}</dd>
            </>
          )}
          {payment.method !== 'CASH' && (
            <>
              <dt>Nội dung CK</dt>
              <dd className="k-mono">{payment.transferContent ?? '—'}</dd>
              <dt>Mã ngân hàng</dt>
              <dd className="k-mono">{payment.bankReference ?? '—'}</dd>
              <dt>Xác minh bởi</dt>
              <dd>{payment.verifiedBy ? staffName(data, payment.verifiedBy) : 'Chưa xác minh'}</dd>
            </>
          )}
          {payment.failureReason && (
            <>
              <dt>Lý do lỗi</dt>
              <dd className="c-text-danger">{payment.failureReason}</dd>
            </>
          )}
          {payment.cancelledBy && (
            <>
              <dt>Hủy yêu cầu bởi</dt>
              <dd>{staffName(data, payment.cancelledBy)}</dd>
            </>
          )}
          {payment.voidedAt && (
            <>
              <dt>Hủy thanh toán</dt>
              <dd>
                {when(payment.voidedAt)} · duyệt bởi {staffName(data, payment.voidedBy)}
              </dd>
            </>
          )}
        </dl>
      </section>

      <VoidRequestForm payment={payment} />

      {requests.length > 0 && (
        <section className="k-panel">
          <h3 className="k-panel-title">Yêu cầu liên quan</h3>
          <ul className="k-rounds">
            {requests.map((r) => (
              <li key={r.id}>
                <span className="c-inline-gap">
                  <Link to={cashierPaths.request(r.id)} className="k-link"></Link>
                  {REQUEST_TYPE_LABEL[r.type]}
                  <RequestStatusBadge status={r.status} />
                </span>
                <span className="k-muted">
                  {r.reason}
                  {r.decisionNote ? ` — ${r.decisionNote}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="k-callout">
        <Icon name="info" size={14} />
        <span>Giao dịch đã ghi nhận không chỉnh sửa trực tiếp.</span>
      </p>
    </div>
  )
}
