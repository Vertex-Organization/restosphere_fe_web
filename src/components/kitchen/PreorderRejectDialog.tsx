import { useEffect, useId, useRef, useState } from 'react'
import type { KitchenCommand, KitchenPreorderItem } from '../../api/kitchen/types'
import { REASON_MIN_LENGTH, ReasonHint } from './ReasonHint'

type Run = (command: KitchenCommand, keys: string[]) => Promise<string | null>

export function PreorderRejectDialog({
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
            {
              type: 'reject-preorder',
              itemId: item.id,
              version: item.version,
              reason: reason.trim(),
            },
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
