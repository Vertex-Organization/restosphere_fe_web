import { useRef, useState } from 'react'
import { METHOD_LABEL } from '../../../api/billing/labels'
import { cashSuggestions, computeTotals, formatAmount, formatVnd } from '../../../api/billing/money'
import {
  billView,
  depositRefundText,
  discountBlock,
  hasPermission,
  billTableTitle,
  needsMemberPhone,
  paymentBlock,
  shiftsEnabled,
  surplusChoiceError,
  type BillView,
} from '../../../api/billing/selectors'
import type {
  BillingConfig,
  CashierData,
  CashierStaff,
  Payment,
  PaymentMethod,
  SurplusChoice,
} from '../../../api/billing/types'
import { BillLines, BillTotals } from '../../../components/billing/BillParts'
import { Icon, type IconName } from '../../../components/billing/Icon'
import { MergedTables } from '../../../components/billing/MergedTables'
import { MoneyConfirmDialog } from '../../../components/billing/MoneyConfirmDialog'
import { QrCode } from '../../../components/billing/QrCode'
import {
  Alert,
  CopyButton,
  Dialog,
  MoneyInput,
  PaymentStatusBadge,
} from '../../../components/billing/ui'
import { formatTime } from '../../../components/kitchen/format'
import { KitchenLink as Link } from '../../../components/kitchen/KitchenLink'
import { useCashierSnapshot } from '../../../hooks/billing/cashierDataContext'
import { cashierPaths, navigate } from '../../../routes/cashierRouter'

const METHODS: { id: PaymentMethod; icon: IconName; hint: string }[] = [
  { id: 'CASH', icon: 'cash', hint: 'Nhận tiền tại quầy' },
  { id: 'PAYOS', icon: 'bank', hint: 'Khách quét QR, tự ghi nhận' },
]

/** One key per payment attempt: a retried submit of the same attempt can never be recorded twice. */
function newAttemptKey(billId: string) {
  const random =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
  return `pay-${billId}-${random}`
}

export default function CashierPaymentPage({ billId }: { billId: string }) {
  const { data, user } = useCashierSnapshot()
  const view = billView(data, billId)
  const [method, setMethod] = useState<PaymentMethod>(() => (view?.pending ? 'PAYOS' : 'CASH'))
  const [doneId, setDoneId] = useState<string | null>(null)

  if (!view) {
    return (
      <div className="c-empty">
        <p>Không tìm thấy hóa đơn.</p>
        <Link to={cashierPaths.pos} className="k-btn k-btn--primary">
          Về quầy thu ngân
        </Link>
      </div>
    )
  }
  if (!hasPermission(user, 'payments.view'))
    return (
      <div className="c-empty">
        <p>Bạn không có quyền xem thanh toán.</p>
      </div>
    )

  const { bill } = view
  const tableCodes = billTableTitle(view)
  const done = doneId ? data.payments.find((p) => p.id === doneId) : undefined
  const effective = view.pending ? 'PAYOS' : method

  let main
  if (done) {
    main = <PaymentResult payment={done} view={view} onContinue={() => setDoneId(null)} />
  } else if (bill.status === 'PAID') {
    main = <PaidPanel view={view} />
  } else if (view.remaining === 0) {
    main = <ZeroDuePanel data={data} view={view} user={user} />
  } else {
    main = (
      <>
        <div className="c-pay-due">
          <span className="c-pay-due-label">{view.paid ? 'Còn phải thu' : 'Cần thu'}</span>
          <b className="c-pay-due-amount">{formatVnd(view.remaining)}</b>
          {view.paid > 0 && (
            <span className="c-pay-due-sub">
              Tổng {formatVnd(bill.totals.total)}
              {bill.deposit ? ` · đã cọc ${formatVnd(bill.deposit)}` : ''}
              {view.counterPaid > 0 ? ` · đã thu ${formatVnd(view.counterPaid)}` : ''}
            </span>
          )}
        </div>
        <div className="c-methods" role="radiogroup" aria-label="Phương thức thanh toán">
          {METHODS.map((m) => {
            const enabled = data.config.methods[m.id] && (!view.pending || m.id === 'PAYOS')
            return (
              <label key={m.id} className="c-method">
                <input
                  type="radio"
                  name="method"
                  checked={effective === m.id}
                  disabled={!enabled}
                  onChange={() => setMethod(m.id)}
                />
                <span className="c-method-box">
                  <Icon name={m.icon} size={20} />
                  <span className="c-method-text">
                    <b>{METHOD_LABEL[m.id]}</b>
                    <small>{m.hint}</small>
                  </span>
                </span>
              </label>
            )
          })}
        </div>
        {view.failed && !view.pending && (
          <Alert tone="danger" icon="xCircle">
            <b>Lần chuyển khoản trước bị lỗi.</b> {view.failed.failureReason}
          </Alert>
        )}
        {effective === 'CASH' && (
          <CashForm key={bill.id} data={data} view={view} user={user} onDone={setDoneId} />
        )}
        {effective === 'PAYOS' && <PayosPanel data={data} view={view} user={user} />}
      </>
    )
  }

  return (
    <div className="c-checkout-page">
      <div className="c-page-bar">
        <Link to={cashierPaths.posBill(bill.id)} className="k-back">
          <Icon name="chevronLeft" />
          Quầy
        </Link>
        <h2 className="c-page-title">
          Thanh toán · Bàn {view.representative.code}
          <MergedTables view={view} />
        </h2>
        <span className="c-bill-code">{bill.code}</span>
      </div>

      <div className="c-checkout">
        <section className="c-card c-pay" aria-label="Thu tiền">
          {main}
        </section>

        <aside className="c-card c-pay-summary" aria-label="Hóa đơn">
          <div className="c-summary-head">
            <b>Bàn {tableCodes}</b>
            <span>
              {view.guests} khách · {view.dishCount} món
            </span>
            <Link to={cashierPaths.bill(bill.id)} className="k-btn k-btn--ghost c-bill-more">
              Chi tiết
              <Icon name="chevronRight" size={14} />
            </Link>
          </div>
          <div className="c-summary-lines">
            <BillLines view={view} menu={data.menu} compact />
          </div>
          <DiscountSection view={view} user={user} config={data.config} />
          <div className="c-summary-total">
            <span>Tổng hóa đơn</span>
            <b>{formatVnd(bill.totals.total)}</b>
          </div>
          {!!bill.deposit && (
            <div className="c-summary-deposit">
              <span>Đã cọc</span>
              <b>−{formatVnd(bill.deposit)}</b>
            </div>
          )}
          {view.payments.length > 0 && (
            <details className="c-pay-history">
              <summary>{view.payments.length} giao dịch của hóa đơn</summary>
              <ul>
                {view.payments.map((p) => (
                  <li key={p.id}>
                    <Link to={cashierPaths.transaction(p.id)} className="k-link k-mono">
                      Xem
                    </Link>
                    <span>
                      {METHOD_LABEL[p.method]} · {formatTime(p.createdAt)}
                    </span>
                    <b>{formatAmount(p.amount)}</b>
                    <PaymentStatusBadge status={p.status} />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </aside>
      </div>
    </div>
  )
}

function DiscountSection({
  view,
  user,
  config,
}: {
  view: BillView
  user: CashierStaff
  config: BillingConfig
}) {
  const { run, isPending } = useCashierSnapshot()
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const { bill } = view
  const busy = isPending(`discount:${bill.id}`)
  const totalAfterRemoval = computeTotals(view.items, undefined, config).total
  const canRemove =
    !!bill.discount &&
    !view.pending &&
    !discountBlock(view, user) &&
    hasPermission(user, 'bills.prepare')

  const remove = async () => {
    if (busy) return
    const outcome = await run(
      { type: 'remove-discount', billId: bill.id, billVersion: bill.version },
      [`discount:${bill.id}`],
    )
    if (outcome && !outcome.ok) setError(outcome.error)
  }

  return (
    <>
      <BillTotals
        bill={bill}
        config={config}
        discountAction={
          canRemove ? (
            <button
              type="button"
              className="k-btn k-btn--outline c-mini-btn"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              Gỡ
            </button>
          ) : null
        }
      />
      {confirming && (
        <MoneyConfirmDialog
          title="Gỡ mã giảm giá"
          confirmLabel={`Gỡ giảm giá, tổng ${formatVnd(totalAfterRemoval)}`}
          busyLabel="Đang gỡ…"
          busy={busy}
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            void remove().then(() => setConfirming(false))
          }}
        >
          <dl className="c-totals">
            <div>
              <dt>Giảm giá sẽ gỡ</dt>
              <dd>−{formatVnd(bill.totals.discount)}</dd>
            </div>
            <div>
              <dt>Tổng hiện tại</dt>
              <dd>{formatVnd(bill.totals.total)}</dd>
            </div>
            <div className="c-totals-sum">
              <dt>Tổng sau khi gỡ</dt>
              <dd>{formatVnd(totalAfterRemoval)}</dd>
            </div>
          </dl>
        </MoneyConfirmDialog>
      )}
      <DiscountCodeBox view={view} user={user} error={error} onError={setError} />
    </>
  )
}

function DiscountCodeBox({
  view,
  user,
  error,
  onError: setError,
}: {
  view: BillView
  user: CashierStaff
  error: string
  onError: (message: string) => void
}) {
  const { run, isPending } = useCashierSnapshot()
  const [code, setCode] = useState('')
  const [phone, setPhone] = useState('')
  const [askPhone, setAskPhone] = useState(false)
  const { bill } = view
  const busy = isPending(`discount:${bill.id}`)
  const applied = bill.discount?.code

  const apply = async () => {
    const trimmed = code.trim()
    if (busy) return
    if (!trimmed) return setError('Nhập mã giảm giá.')
    if (askPhone && !phone.trim()) return setError('Nhập số điện thoại thành viên.')
    const outcome = await run(
      {
        type: 'apply-discount-code',
        billId: bill.id,
        billVersion: bill.version,
        code: trimmed,
        ...(askPhone ? { phone: phone.trim() } : {}),
      },
      [`discount:${bill.id}`],
    )
    if (!outcome) return
    if (outcome.ok) {
      setCode('')
      setPhone('')
      setAskPhone(false)
      setError('')
      return
    }
    if (needsMemberPhone(outcome.error)) setAskPhone(true)
    setError(outcome.error)
  }

  if (view.pending) {
    return (
      <div className="c-discount-code">
        <p className="k-hint">Hủy QR trước khi đổi mã</p>
      </div>
    )
  }

  if (applied) {
    return error ? (
      <p className="k-hint" role="alert">
        {error}
      </p>
    ) : null
  }

  if (bill.status === 'PAID') return null
  const block = discountBlock(view, user)
  if (block) return <p className="k-hint">{block}</p>

  return (
    <form
      className="c-discount-code"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void apply()
      }}
    >
      <label className="k-field">
        <span className="k-label">Mã giảm giá</span>
        <span className="c-discount-row">
          <input
            className="k-input"
            autoComplete="off"
            spellCheck={false}
            value={code}
            disabled={busy}
            aria-invalid={!!error}
            onChange={(e) => {
              setCode(e.target.value)
              setError('')
            }}
          />
          <button type="submit" className="k-btn" disabled={busy || !code.trim()} aria-busy={busy}>
            {busy ? 'Đang áp…' : 'Áp dụng'}
          </button>
        </span>
      </label>
      {askPhone && (
        <label className="k-field">
          <span className="k-label">SĐT thành viên</span>
          <input
            className="k-input"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            disabled={busy}
            onChange={(e) => {
              setPhone(e.target.value)
              setError('')
            }}
          />
        </label>
      )}
      {error && (
        <p className="k-hint" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

function ZeroDuePanel({
  data,
  view,
  user,
}: {
  data: CashierData
  view: BillView
  user: CashierStaff
}) {
  const { run, isPending } = useCashierSnapshot()
  const [error, setError] = useState('')
  const [surplus, setSurplus] = useState<SurplusChoice>()
  const [confirming, setConfirming] = useState(false)
  const busy = isPending(`pay:${view.bill.id}`)
  const block = paymentBlock(data, view, user)
  const blocked = block && block.code !== 'NOTHING_DUE' ? block : null
  const refund = view.bill.depositRefund
  const choiceError = surplusChoiceError(refund, surplus)
  const refundCash = refund && surplus === 'REFUND_CASH' ? refund : 0

  const ask = () => {
    if (busy || blocked) return
    if (choiceError) return setError(choiceError)
    setConfirming(true)
  }

  const close = async () => {
    if (busy || blocked) return
    if (choiceError) return setError(choiceError)
    const outcome = await run(
      {
        type: 'close-zero',
        billId: view.bill.id,
        billVersion: view.bill.version,
        ...(refund ? { surplus } : {}),
      },
      [`pay:${view.bill.id}`],
    )
    if (!outcome) return
    if (!outcome.ok) return setError(outcome.error)
    navigate(cashierPaths.receipt(view.bill.id))
  }

  return (
    <div className="c-tender">
      <p className="c-pay-due-sub">
        {view.bill.deposit
          ? 'Tiền cọc đã đủ, không cần thu thêm'
          : 'Hóa đơn 0đ, không cần thu tiền'}
      </p>
      {blocked && (
        <Alert tone="warning" icon="info">
          {blocked.text}
        </Alert>
      )}
      {!!refund && (
        <fieldset className="c-surplus">
          <legend className="k-label">{depositRefundText(refund)}</legend>
          <label className="c-surplus-option">
            <input
              type="radio"
              name={`surplus-${view.bill.id}`}
              checked={surplus === 'REFUND_CASH'}
              disabled={busy}
              onChange={() => {
                setSurplus('REFUND_CASH')
                setError('')
              }}
            />
            Hoàn tiền mặt cho khách ({formatVnd(refund)})
          </label>
          <label className="c-surplus-option">
            <input
              type="radio"
              name={`surplus-${view.bill.id}`}
              checked={surplus === 'VOLUNTARY'}
              disabled={busy}
              onChange={() => {
                setSurplus('VOLUNTARY')
                setError('')
              }}
            />
            Khách tự nguyện để lại, không hoàn
          </label>
          <p className="k-hint">
            {shiftsEnabled(data)
              ? 'Hoàn tiền mặt sẽ trừ vào két của ca này. Không hoàn qua payOS.'
              : 'Hoàn tiền mặt cho khách tại quầy. Không hoàn qua payOS.'}
          </p>
        </fieldset>
      )}
      {error && (
        <Alert tone="danger" icon="alert">
          {error}
        </Alert>
      )}
      <button
        type="button"
        className="k-btn k-btn--primary c-confirm"
        disabled={busy || !!blocked || !!choiceError}
        aria-busy={busy}
        onClick={ask}
      >
        {busy ? 'Đang đóng…' : 'Đóng hóa đơn'}
      </button>
      {confirming && (
        <MoneyConfirmDialog
          title="Đóng hóa đơn"
          confirmLabel={refundCash ? `Hoàn ${formatVnd(refundCash)} và đóng` : 'Đóng hóa đơn'}
          busyLabel="Đang đóng…"
          busy={busy}
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            void close().then(() => setConfirming(false))
          }}
        >
          {refundCash ? (
            <dl className="c-totals">
              <div className="c-totals-sum">
                <dt>Hoàn tiền mặt cho khách</dt>
                <dd>{formatVnd(refundCash)}</dd>
              </div>
            </dl>
          ) : refund ? (
            <p>
              Khách để lại phần cọc dư {formatVnd(refund)}, không hoàn. Đóng hóa đơn này?
            </p>
          ) : view.bill.deposit ? (
            <p>
              Tiền cọc {formatVnd(view.bill.deposit)} đã đủ trả hóa đơn, không cần thu thêm. Đóng
              hóa đơn này?
            </p>
          ) : (
            <p>Hóa đơn 0đ, không cần thu tiền. Đóng hóa đơn này?</p>
          )}
        </MoneyConfirmDialog>
      )}
    </div>
  )
}

function CashForm({
  data,
  view,
  user,
  onDone,
}: {
  data: CashierData
  view: BillView
  user: CashierStaff
  onDone: (id: string) => void
}) {
  const { run, isPending } = useCashierSnapshot()
  const [tendered, setTendered] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [confirming, setConfirming] = useState(false)
  const attempt = useRef<string | null>(null)
  const tenderInput = useRef<HTMLInputElement>(null)
  const busy = isPending(`pay:${view.bill.id}`)
  const block = paymentBlock(data, view, user)

  const remaining = view.remaining
  const entered = tendered !== null && tendered > 0 ? tendered : 0
  const full = entered >= remaining
  const collect = full ? remaining : entered
  const change = full ? entered - remaining : 0
  const edit = (value: number | null) => {
    attempt.current = null
    setError('')
    setTendered(value)
  }

  const ask = () => {
    if (busy || block) return
    if (!entered) {
      tenderInput.current?.focus()
      return setError('Nhập số tiền khách đưa.')
    }
    setConfirming(true)
  }

  const submit = async () => {
    if (busy || block || !entered) return
    attempt.current ??= newAttemptKey(view.bill.id)
    const outcome = await run(
      {
        type: 'pay-cash',
        billId: view.bill.id,
        billVersion: view.bill.version,
        amount: collect,
        tendered: entered,
        idempotencyKey: attempt.current,
      },
      [`pay:${view.bill.id}`],
    )
    if (!outcome) return
    if (!outcome.ok) return setError(outcome.error)
    attempt.current = null
    if (full) {
      if (outcome.result.ref) onDone(outcome.result.ref)
      return
    }
    setTendered(null)
    tenderInput.current?.focus()
  }

  if (block)
    return (
      <Alert tone="warning" icon="info">
        {block.text}
      </Alert>
    )

  return (
    <>
      <form
        className="c-tender c-tender--cash"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          ask()
        }}
      >
        <MoneyInput
          label="Khách đưa"
          value={tendered}
          onChange={(value) => edit(value || null)}
          large
          autoFocus
          inputRef={tenderInput}
          placeholder="Nhập số tiền khách đưa"
        />
        <div className="c-quick" role="group" aria-label="Chọn nhanh số tiền khách đưa">
          {cashSuggestions(remaining).map((value) => (
            <button
              key={value}
              type="button"
              className="c-quick-btn"
              aria-pressed={tendered === value}
              onClick={() => edit(value)}
            >
              {value === remaining ? 'Đủ tiền' : formatAmount(value)}
            </button>
          ))}
        </div>
        <p className={full ? 'c-cash-note c-cash-note--change' : 'c-cash-note'} aria-live="polite">
          {!!entered &&
            (full
              ? `Trả lại khách ${formatVnd(change)}`
              : `Còn thiếu ${formatVnd(remaining - entered)}`)}
        </p>
        {error && (
          <Alert tone="danger" icon="alert">
            {error}
          </Alert>
        )}
        <button
          type="submit"
          className="k-btn k-btn--primary c-confirm"
          disabled={busy || !entered}
          aria-busy={busy}
        >
          {busy ? (
            'Đang ghi nhận…'
          ) : (
            <>
              {full || !entered ? 'Xác nhận thu' : 'Thu'} {formatVnd(entered ? collect : remaining)}
              <Icon name="check" />
            </>
          )}
        </button>
      </form>
      {confirming && (
        <MoneyConfirmDialog
          title="Xác nhận thu tiền mặt"
          confirmLabel={`Thu ${formatVnd(collect)}`}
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
              <dd>{formatVnd(entered)}</dd>
            </div>
            <div className="c-totals-sum">
              <dt>Số tiền thu</dt>
              <dd>{formatVnd(collect)}</dd>
            </div>
            {full ? (
              <div>
                <dt>Trả lại khách</dt>
                <dd>{formatVnd(change)}</dd>
              </div>
            ) : (
              <div>
                <dt>Còn thiếu sau lần thu này</dt>
                <dd>{formatVnd(remaining - entered)}</dd>
              </div>
            )}
          </dl>
        </MoneyConfirmDialog>
      )}
    </>
  )
}

function PayosPanel({
  data,
  view,
  user,
}: {
  data: CashierData
  view: BillView
  user: CashierStaff
}) {
  const { run, isPending } = useCashierSnapshot()
  const [error, setError] = useState('')
  const busy = isPending(`pay:${view.bill.id}`)

  if (view.pending) return <PendingPayos payment={view.pending} user={user} />
  const block = paymentBlock(data, view, user)
  if (block)
    return (
      <Alert tone="warning" icon="info">
        {block.text}
      </Alert>
    )

  const create = async () => {
    if (busy) return
    const outcome = await run(
      { type: 'create-payos-link', billId: view.bill.id, billVersion: view.bill.version },
      [`pay:${view.bill.id}`],
    )
    if (outcome && !outcome.ok) setError(outcome.error)
  }

  return (
    <div className="c-tender">
      <p className="k-hint">
        Tạo mã QR cho phần còn lại {formatVnd(view.remaining)}. Khách quét bằng ứng dụng ngân hàng,
        hệ thống tự ghi nhận khi tiền về. In phiếu để khách quét ngay trên bill.
      </p>
      {error && (
        <Alert tone="danger" icon="alert">
          {error}
        </Alert>
      )}
      <button
        type="button"
        className="k-btn k-btn--primary c-confirm"
        disabled={busy}
        aria-busy={busy}
        onClick={() => void create()}
      >
        {busy ? 'Đang tạo…' : `Tạo mã QR ${formatVnd(view.remaining)}`}
      </button>
    </div>
  )
}

function PendingPayos({ payment, user }: { payment: Payment; user: CashierStaff }) {
  const { run, isPending } = useCashierSnapshot()
  const [error, setError] = useState('')
  const busy = isPending(`pay:${payment.billId}`)
  const [confirming, setConfirming] = useState(false)
  const canCreate = hasPermission(user, 'payments.create')

  const cancel = async () => {
    if (busy) return
    const outcome = await run({ type: 'cancel-payos-link', billId: payment.billId }, [
      `pay:${payment.billId}`,
    ])
    if (outcome && !outcome.ok) {
      setConfirming(false)
      setError(outcome.error)
    }
  }

  const refresh = async () => {
    if (busy) return
    const outcome = await run({ type: 'refresh-payment', paymentId: payment.id }, [
      `pay:${payment.billId}`,
    ])
    if (outcome && !outcome.ok) setError(outcome.error)
  }

  return (
    <div className="c-tender">
      <ol className="c-steps" aria-label="Trạng thái thanh toán payOS">
        <li className="c-step c-step--done">
          <Icon name="check" size={13} />
          Đã tạo mã QR {formatTime(payment.createdAt)}
        </li>
        <li className="c-step c-step--current" aria-current="step">
          <span className="k-spinner c-step-spin" aria-hidden="true" />
          Đang chờ khách quét
        </li>
        <li className="c-step">Đã nhận tiền</li>
      </ol>
      <dl className="c-transfer">
        <div className="c-transfer-amount">
          <dt>Số tiền</dt>
          <dd>{formatVnd(payment.amount)}</dd>
        </div>
        {payment.checkoutUrl && (
          <div>
            <dt>Link thanh toán</dt>
            <dd className="k-mono">
              <a href={payment.checkoutUrl} target="_blank" rel="noreferrer">
                Mở trang thanh toán
              </a>{' '}
              <CopyButton value={payment.checkoutUrl} label="link thanh toán" />
            </dd>
          </div>
        )}
      </dl>
      <PayosQr payment={payment} />
      {error && (
        <Alert tone="danger" icon="alert">
          {error}
        </Alert>
      )}
      <div className="c-row-actions">
        <Link to={cashierPaths.receipt(payment.billId)} className="k-btn k-btn--outline">
          <Icon name="printer" />
          In bill có QR
        </Link>
        {canCreate && (
          <>
            <button
              type="button"
              className="k-btn k-btn--outline"
              disabled={busy}
              onClick={() => setConfirming(true)}
            >
              Hủy QR
            </button>
            <button
              type="button"
              className="k-btn k-btn--primary"
              disabled={busy}
              aria-busy={busy}
              onClick={() => void refresh()}
            >
              Kiểm tra lại
            </button>
          </>
        )}
      </div>
      {confirming && (
        <Dialog
          title="Hủy mã QR payOS"
          onClose={() => setConfirming(false)}
          onSubmit={() => void cancel()}
          footer={
            <>
              <button type="button" className="k-btn" onClick={() => setConfirming(false)}>
                Giữ mã QR
              </button>
              <button
                type="submit"
                className="k-btn k-btn--primary"
                disabled={busy}
                aria-busy={busy}
              >
                {busy ? 'Đang hủy…' : 'Hủy QR'}
              </button>
            </>
          }
        >
          <p>Hủy mã QR này? Khách sẽ không quét để trả được nữa. Mã giảm giá đã áp vẫn giữ.</p>
        </Dialog>
      )}
    </div>
  )
}

function PayosQr({ payment }: { payment: Payment }) {
  if (!payment.qrCode) {
    return <p className="k-hint">payOS chưa trả nội dung QR, dùng link thanh toán ở trên.</p>
  }
  return <QrCode value={payment.qrCode} label="Mã QR payOS" />
}

function PaymentResult({
  payment,
  view,
  onContinue,
}: {
  payment: Payment
  view: BillView
  onContinue: () => void
}) {
  const settled = view.bill.status === 'PAID'
  return (
    <div className="c-result" role="status">
      <span className="c-result-icon">
        <Icon name="check" size={26} />
      </span>
      <p className="c-result-title">
        Đã thu {formatVnd(payment.amount)} {METHOD_LABEL[payment.method].toLowerCase()}
      </p>
      {payment.method === 'CASH' && (
        <div className="c-result-change">
          <span>Trả lại khách</span>
          <b>{formatVnd(payment.change ?? 0)}</b>
          <small>Khách đưa {formatVnd(payment.tendered ?? 0)}</small>
        </div>
      )}
      <p className="c-result-line">
        {settled ? (
          <>
            Hóa đơn {view.bill.code} đã thanh toán đủ. Phiên phục vụ đã đóng và bàn{' '}
            {billTableTitle(view)} đã được trả.
          </>
        ) : (
          <>
            Còn phải thu <b>{formatVnd(view.remaining)}</b>.
          </>
        )}
      </p>
      <div className="c-result-actions">
        <Link to={cashierPaths.pos} className="k-btn k-btn--lg">
          Về quầy
        </Link>
        {settled ? (
          <Link
            to={cashierPaths.receipt(view.bill.id)}
            className="k-btn k-btn--primary k-btn--lg"
            autoFocus
          >
            <Icon name="printer" />
            In hóa đơn
          </Link>
        ) : (
          <button
            type="button"
            className="k-btn k-btn--primary k-btn--lg"
            onClick={onContinue}
            autoFocus
          >
            Thu tiếp phần còn lại
          </button>
        )}
      </div>
    </div>
  )
}

function PaidPanel({ view }: { view: BillView }) {
  const succeeded = view.payments.filter((p) => p.status === 'SUCCEEDED')
  return (
    <div className="c-result" role="status">
      <span className="c-result-icon">
        <Icon name="check" size={26} />
      </span>
      <p className="c-result-title">Hóa đơn đã thanh toán đủ {formatVnd(view.bill.totals.total)}</p>
      <ul className="c-result-list">
        {succeeded.map((p) => (
          <li key={p.id}>
            <Icon name={p.method === 'CASH' ? 'cash' : 'bank'} size={14} />
            {METHOD_LABEL[p.method]} {formatVnd(p.amount)}
            {p.verifiedBy === 'BANK' ? ' · ngân hàng xác minh' : ''}
          </li>
        ))}
      </ul>
      <div className="c-result-actions">
        <Link to={cashierPaths.pos} className="k-btn k-btn--lg">
          Về quầy
        </Link>
        <Link to={cashierPaths.receipt(view.bill.id)} className="k-btn k-btn--primary k-btn--lg">
          <Icon name="printer" />
          In hóa đơn
        </Link>
      </div>
    </div>
  )
}
