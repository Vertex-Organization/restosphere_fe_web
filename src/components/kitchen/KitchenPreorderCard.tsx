import { useEffect, useId, useRef, useState } from 'react'
import { preorderBadge, type PreorderView } from '../../api/kitchen/preorders'
import type { KitchenCommand, KitchenPreorderItem } from '../../api/kitchen/types'
import { formatDuration, formatTime } from './format'
import { Badge } from './KitchenStatusBadge'
import { REASON_MIN_LENGTH, ReasonHint } from './ReasonHint'

const refs = (items: KitchenPreorderItem[]) => items.map((i) => ({ id: i.id, version: i.version }))

type Run = (command: KitchenCommand, keys: string[]) => Promise<string | null>

function RejectDialog({
  item,
  run,
  onClose,
}: {
  item: KitchenPreorderItem
  run: Run
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const hintId = useId()
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  const valid = reason.trim().length >= REASON_MIN_LENGTH
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="k-panel k-reject-dialog"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
    >
      <form
        className="k-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (busy || !valid) return
          setBusy(true)
          void run(
            { type: 'reject-preorder', itemId: item.id, version: item.version, reason: reason.trim() },
            [item.id],
          ).then((ok) => {
            setBusy(false)
            if (ok) onClose()
            else setError('Không thể từ chối món. Kiểm tra trạng thái và lý do, rồi thử lại.')
          })
        }}
      >
        <h2 id={titleId} className="k-panel-title">
          Từ chối {item.name}
        </h2>
        <label className="k-field">
          <span className="k-label">Lý do từ chối</span>
          <textarea
            className="k-input"
            required
            minLength={5}
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-describedby={hintId}
            autoFocus
          />
          <ReasonHint id={hintId} value={reason} />
        </label>
        {error && (
          <p role="alert" className="k-form-error">
            {error}
          </p>
        )}
        <div className="k-form-row">
          <button type="button" className="k-btn" disabled={busy} onClick={onClose}>
            Quay lại
          </button>
          <button type="submit" className="k-btn k-btn--danger" disabled={busy || !valid}>
            Từ chối
          </button>
        </div>
      </form>
    </dialog>
  )
}

export function KitchenPreorderCard({
  booking,
  run,
  isPending,
}: {
  booking: PreorderView
  run: Run
  isPending: (key: string) => boolean
}) {
  const [rejecting, setRejecting] = useState<KitchenPreorderItem | null>(null)
  const waiting = booking.items.filter((i) => i.status === 'WAITING')
  const preparing = booking.items.filter((i) => i.status === 'PREPARING')
  const busy = booking.items.some((i) => isPending(i.id))
  const cookLabel = booking.due
    ? 'Đã đến giờ làm'
    : `Bắt đầu làm sau ${formatDuration(booking.minutesToCook)}`
  return (
    <article
      className={`k-preorder${booking.due ? ' k-preorder--due' : ''}${booking.overdue ? ' k-preorder--late' : ''}`}
      aria-label={`Đơn đặt trước ${booking.code}`}
    >
      {rejecting && (
        <RejectDialog item={rejecting} run={run} onClose={() => setRejecting(null)} />
      )}
      <header className="k-preorder-head">
        <div>
          <strong className="k-mono">{booking.code}</strong>
          <span className="k-muted">
            {' '}
            · {booking.customer} · {booking.guests} khách
            {booking.tables.length > 0 && ` · Bàn ${booking.tables.join(', ')}`}
          </span>
        </div>
        <div className="k-preorder-times">
          <span>Khách đến {formatTime(booking.startsAt)}</span>
          <Badge tone={booking.due ? 'warning' : 'neutral'}>{cookLabel}</Badge>
          {booking.overdue && <Badge tone="danger">Khách đã đến giờ</Badge>}
          {booking.allReady && <Badge tone="success">Đã xong hết</Badge>}
        </div>
      </header>
      <ul className="k-preorder-items">
        {booking.items.map((item) => {
          const badge = preorderBadge(item.status)
          return (
            <li key={item.id} className={`k-preorder-item k-preorder-item--${item.status.toLowerCase()}`}>
              <span className="k-item-qty">{item.quantity} x</span>
              <span className="k-item-name">{item.name}</span>
              <Badge tone={badge.tone}>{badge.label}</Badge>
              {item.note && <span className="k-note">{item.note}</span>}
              {item.rejectionReason && <span className="k-muted">{item.rejectionReason}</span>}
              {item.status === 'WAITING' && (
                <button
                  type="button"
                  className="k-btn k-btn--outline"
                  disabled={isPending(item.id)}
                  onClick={() =>
                    void run({ type: 'start-preorder', items: refs([item]) }, [item.id])
                  }
                >
                  Bắt đầu
                </button>
              )}
              {item.status === 'PREPARING' && (
                <button
                  type="button"
                  className="k-btn k-btn--primary"
                  disabled={isPending(item.id)}
                  onClick={() =>
                    void run({ type: 'complete-preorder', items: refs([item]) }, [item.id])
                  }
                >
                  Xong
                </button>
              )}
              {(item.status === 'WAITING' || item.status === 'PREPARING') && (
                <button
                  type="button"
                  className="k-btn k-btn--danger"
                  disabled={isPending(item.id)}
                  onClick={() => setRejecting(item)}
                >
                  Từ chối
                </button>
              )}
            </li>
          )
        })}
      </ul>
      <footer className="k-preorder-foot">
        {waiting.length > 1 && (
          <button
            type="button"
            className="k-btn k-btn--outline"
            disabled={busy}
            onClick={() =>
              void run(
                { type: 'start-preorder', items: refs(waiting) },
                waiting.map((i) => i.id),
              )
            }
          >
            Bắt đầu cả đơn ({waiting.length} món)
          </button>
        )}
        {preparing.length > 1 && (
          <button
            type="button"
            className="k-btn k-btn--primary"
            disabled={busy}
            onClick={() =>
              void run(
                { type: 'complete-preorder', items: refs(preparing) },
                preparing.map((i) => i.id),
              )
            }
          >
            Xong cả đơn ({preparing.length} món)
          </button>
        )}
      </footer>
    </article>
  )
}
