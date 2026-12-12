import type { ReactNode } from 'react'
import { Dialog } from './ui'

export function MoneyConfirmDialog({
  title,
  confirmLabel,
  busyLabel,
  busy,
  onConfirm,
  onClose,
  children,
}: {
  title: string
  confirmLabel: string
  busyLabel: string
  busy: boolean
  onConfirm: () => void
  onClose: () => void
  children: ReactNode
}) {
  const close = () => {
    if (!busy) onClose()
  }
  return (
    <Dialog
      title={title}
      onClose={close}
      onSubmit={() => {
        if (!busy) onConfirm()
      }}
      footer={
        <>
          <button type="button" className="k-btn" disabled={busy} onClick={close}>
            Hủy
          </button>
          <button type="submit" className="k-btn k-btn--primary" disabled={busy} aria-busy={busy}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </>
      }
    >
      {children}
    </Dialog>
  )
}
