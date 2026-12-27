import { useRef, useState } from 'react'
import { cashSuggestions, formatAmount, formatVnd } from '../../../api/billing/money'
import { hasPermission, openShiftOf, shiftsEnabled } from '../../../api/billing/selectors'
import type { PendingDeposit } from '../../../api/billing/types'
import { MoneyConfirmDialog } from '../../../components/billing/MoneyConfirmDialog'
import { Alert, MoneyInput } from '../../../components/billing/ui'
import { formatDate, formatTime } from '../../../components/kitchen/format'
import { KitchenLink as Link } from '../../../components/kitchen/KitchenLink'
import { useCashierSnapshot } from '../../../hooks/billing/cashierDataContext'
import { cashierPaths } from '../../../routes/cashierRouter'

function newAttemptKey(reservationId: string) {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  return `dep-${reservationId}-${random}`
}

/** Bookings reception handed over to take the deposit in cash; the cashier never works off a note. */
export default function CashierDepositsPage() {
  const { data, user } = useCashierSnapshot()
  const [openId, setOpenId] = useState('')
  const canPay = hasPermission(user, 'payments.create')
  // With shifts turned off the cashier takes deposits without opening one.
  const hasShift = !shiftsEnabled(data) || !!openShiftOf(data, user.id)

  return (
    <div className="c-deposits">
      <div className="c-page-bar">
        <h2 className="c-page-title">Cọc chờ thu</h2>
        <span className="k-hint">{data.pendingDeposits.length} đặt bàn</span>
      </div>
      {!hasShift && (
        <Alert tone="warning" icon="info">
          Mở ca thu ngân trước khi thu cọc.
        </Alert>
      )}
      <p className="k-hint">
        Tiền cọc không hoàn lại dù khách hủy hay không đến. Lễ tân không nhận tiền, chỉ chuyển đặt
        bàn sang đây.
      </p>
      {data.pendingDeposits.length === 0 ? (
        <div className="c-empty">
          <p>Không có khoản cọc nào đang chờ thu.</p>
        </div>
      ) : (
        <ul className="c-deposit-list">
          {data.pendingDeposits.map((deposit) => (
            <li key={deposit.reservationId} className="c-card">
              <div className="c-deposit-head">
                <div>
                  <b>
                    {deposit.code} · {deposit.customerName}
                  </b>
                  <span className="k-hint">
                    {deposit.phone} · đến {formatTime(deposit.startsAt)}{' '}
                    {formatDate(deposit.startsAt)}
                  </span>
                </div>
                <div className="c-deposit-amount">
                  <b>{formatVnd(deposit.amount)}</b>
                  <span className="k-hint">
                    {deposit.topUp ? 'cọc bổ sung món thêm · ' : ''}hạn thu{' '}
                    {formatTime(deposit.dueAt)}
                  </span>
                </div>
                <button
                  type="button"
                  className="k-btn k-btn--primary"
                  disabled={!canPay || !hasShift}
                  onClick={() =>
                    setOpenId(openId === deposit.reservationId ? '' : deposit.reservationId)
                  }
                >
                  Thu cọc
                </button>
              </div>
              {openId === deposit.reservationId && (
                <DepositForm key={deposit.reservationId} deposit={deposit} />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function DepositForm({ deposit }: { deposit: PendingDeposit }) {
  const { data, run, isPending } = useCashierSnapshot()
  const [tendered, setTendered] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [paidId, setPaidId] = useState('')
  const [confirming, setConfirming] = useState(false)
  const attempt = useRef<string | null>(null)
  const busy = isPending(`deposit:${deposit.reservationId}`)
  const change = tendered === null ? null : tendered - deposit.amount

  const touch = () => {
    attempt.current = null
    setError('')
  }

  const ask = () => {
    if (busy) return
    if (tendered === null) return setError('Nhập số tiền khách đưa.')
    if (tendered < deposit.amount)
      return setError(`Khách đưa còn thiếu ${formatVnd(deposit.amount - tendered)}.`)
    setConfirming(true)
  }

  const submit = async () => {
    if (busy || tendered === null || tendered < deposit.amount) return
    attempt.current ??= newAttemptKey(deposit.reservationId)
    const outcome = await run(
      {
        type: 'deposit-cash',
        reservationId: deposit.reservationId,
        tendered,
        idempotencyKey: attempt.current,
      },
      [`deposit:${deposit.reservationId}`],
    )
    if (!outcome) return
    if (!outcome.ok) return setError(outcome.error)
    attempt.current = null
    if (outcome.result.ref) setPaidId(outcome.result.ref)
  }

  if (paidId) {
    return (
      <div className="c-result" role="status">
        <p className="c-result-title">Đã thu cọc {formatVnd(deposit.amount)}</p>
        {change !== null && change > 0 && (
          <div className="c-result-change">
            <span>Trả lại khách</span>
            <b>{formatVnd(change)}</b>
          </div>
        )}
        <div className="c-result-actions">
          <Link to={cashierPaths.depositReceipt(paidId)} className="k-btn k-btn--primary">
            In biên nhận cọc
          </Link>
        </div>
      </div>
    )
  }

  return (
    <>
      <form
        className="c-tender"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          ask()
        }}
      >
        <p className="k-hint">
          {shiftsEnabled(data)
            ? 'Thu tiền mặt tại quầy, vào két của ca này.'
            : 'Thu tiền mặt tại quầy.'}
        </p>
        <div className="c-tender-row">
          <MoneyInput
            label="Khách đưa"
            value={tendered}
            onChange={(v) => {
              touch()
              setTendered(v)
            }}
            large
            autoFocus
            invalid={change !== null && change < 0}
            placeholder="0"
          />
          <div
            className={change !== null && change < 0 ? 'c-change c-change--short' : 'c-change'}
            aria-live="polite"
          >
            <span>{change !== null && change < 0 ? 'Còn thiếu' : 'Tiền thừa'}</span>
            <b>{change === null ? '—' : formatVnd(Math.abs(change))}</b>
          </div>
        </div>
        <div className="c-quick" role="group" aria-label="Chọn nhanh số tiền khách đưa">
          {cashSuggestions(deposit.amount).map((value) => (
            <button
              key={value}
              type="button"
              className="c-quick-btn"
              aria-pressed={tendered === value}
              onClick={() => {
                touch()
                setTendered(value)
              }}
            >
              {value === deposit.amount ? 'Đủ tiền' : formatAmount(value)}
            </button>
          ))}
        </div>
        {error && (
          <Alert tone="danger" icon="alert">
            {error}
          </Alert>
        )}
        <button
          type="submit"
          className="k-btn k-btn--primary c-confirm"
          disabled={busy}
          aria-busy={busy}
        >
          {busy ? 'Đang ghi nhận…' : `Xác nhận thu cọc ${formatVnd(deposit.amount)}`}
        </button>
      </form>
      {confirming && (
        <MoneyConfirmDialog
          title="Xác nhận thu cọc"
          confirmLabel={`Thu cọc ${formatVnd(deposit.amount)}`}
          busyLabel="Đang ghi nhận…"
          busy={busy}
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            void submit().then(() => setConfirming(false))
          }}
        >
          <dl className="c-totals">
            <div>
              <dt>Khách đưa</dt>
              <dd>{formatVnd(tendered ?? 0)}</dd>
            </div>
            <div className="c-totals-sum">
              <dt>Số tiền cọc thu</dt>
              <dd>{formatVnd(deposit.amount)}</dd>
            </div>
            {change !== null && change > 0 && (
              <div>
                <dt>Trả lại khách</dt>
                <dd>{formatVnd(change)}</dd>
              </div>
            )}
          </dl>
        </MoneyConfirmDialog>
      )}
    </>
  )
}
