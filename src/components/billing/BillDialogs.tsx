import { useId, useState } from 'react'
import { formatVnd, isBillable, lineTotal } from '../../api/billing/money'
import { LAST_LINE_HINT, removeLineBlock, type BillView } from '../../api/billing/selectors'
import type { MenuEntry } from '../../api/billing/types'
import { useCashierData, useCashierSnapshot } from '../../hooks/billing/cashierDataContext'
import { BillLines } from './BillParts'
import { Icon } from './Icon'
import { Dialog } from './ui'

const REMOVE_REASON_MAX = 500

export function RemovableBillLines({ view, menu }: { view: BillView; menu: MenuEntry[] }) {
  const { user } = useCashierSnapshot()
  const [itemId, setItemId] = useState('')
  const hintId = useId()
  const block = removeLineBlock(view, user)
  const last = block === LAST_LINE_HINT

  return (
    <>
      <BillLines
        view={view}
        menu={menu}
        action={
          block && !last
            ? undefined
            : (id) => (
                <button
                  type="button"
                  className="c-link-btn"
                  disabled={last}
                  aria-describedby={last ? hintId : undefined}
                  onClick={() => setItemId(id)}
                >
                  Xóa món
                </button>
              )
        }
      />
      {last && (
        <p id={hintId} className="k-hint">
          {LAST_LINE_HINT}
        </p>
      )}
      {itemId && <RemoveLineDialog view={view} itemId={itemId} onClose={() => setItemId('')} />}
    </>
  )
}

function RemoveLineDialog({
  view,
  itemId,
  onClose,
}: {
  view: BillView
  itemId: string
  onClose: () => void
}) {
  const { run, isPending, user } = useCashierData()
  const block = removeLineBlock(view, user)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const item = view.items.find((i) => i.id === itemId && isBillable(i))
  const busy = isPending(`bill:${view.bill.id}`)
  const qrPending = view.pending?.method === 'PAYOS'

  const submit = async () => {
    if (busy || !item || block) return
    if (!reason.trim()) return setError('Nhập lý do xóa món.')
    setError('')
    const outcome = await run(
      {
        type: 'remove-line',
        billId: view.bill.id,
        itemId: item.id,
        billVersion: view.bill.version,
        reason: reason.trim(),
      },
      [`bill:${view.bill.id}`],
    )
    if (outcome?.ok) onClose()
    else if (outcome) setError(outcome.error)
  }

  return (
    <Dialog
      title="Xóa món khỏi hóa đơn"
      subtitle={`${view.bill.code} · Bàn ${view.table.code}`}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="k-btn" onClick={onClose}>
            Hủy
          </button>
          <button
            type="submit"
            className="k-btn k-btn--danger"
            disabled={busy || !item || !!block}
            aria-busy={busy}
          >
            {busy ? 'Đang xóa…' : 'Xóa món'}
          </button>
        </>
      }
    >
      {item && (
        <p className="c-dialog-line">
          Xóa khỏi hóa đơn:{' '}
          <b>
            {item.quantity} × {item.name}
          </b>{' '}
          · {formatVnd(lineTotal(item))}
        </p>
      )}
      <div className="k-field">
        <label className="k-label" htmlFor="remove-line-reason">
          Lý do
        </label>
        <textarea
          id="remove-line-reason"
          className="k-textarea"
          maxLength={REMOVE_REASON_MAX}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value)
            setError('')
          }}
          placeholder="Ví dụ: khách không gọi món này, phục vụ đã xác nhận"
          aria-describedby="remove-line-count"
          aria-invalid={!!error}
          autoFocus
        />
        <p id="remove-line-count" className="k-hint" aria-live="polite">
          {reason.length}/{REMOVE_REASON_MAX}
        </p>
      </div>
      {qrPending && (
        <p className="k-callout k-callout--warn">
          <Icon name="alert" size={14} />
          <span>QR thanh toán hiện tại sẽ bị hủy, cần tạo lại sau khi xóa.</span>
        </p>
      )}
      {block && (
        <p className="k-form-error" role="alert">
          {block}
        </p>
      )}
      {error && (
        <p className="k-form-error" role="alert">
          <Icon name="alert" size={14} />
          {error}
        </p>
      )}
    </Dialog>
  )
}
