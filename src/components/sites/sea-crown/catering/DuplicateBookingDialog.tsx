import { useEffect, useRef } from 'react'
import type { Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'
import type { RememberedBooking } from './bookingMemory'

type DuplicateBookingDialogProps = {
  open: boolean
  /** Server reason (Vietnamese) naming the time of the other booking. */
  detail: string
  /** Known only when the other booking was made from this tab; never fetched by phone. */
  booking?: RememberedBooking
  sending: boolean
  language: Language
  onBookAnyway: () => void
  onClose: () => void
}

/** Centred warning shown before a second overlapping booking on the same phone is created. */
export function DuplicateBookingDialog({
  open,
  detail,
  booking,
  sending,
  language,
  onBookAnyway,
  onClose,
}: DuplicateBookingDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = BOOKING_COPY[language]

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      className="bk-dup-dialog"
      aria-labelledby="bk-dup-title"
      aria-describedby="bk-dup-text"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      {open && (
        <div className="bk-dup-panel">
          <span className="bk-dup-icon" aria-hidden="true">
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" />
              <path d="M12 9v4M12 17h.01" />
            </svg>
          </span>
          <h2 id="bk-dup-title">{t.duplicateTitle}</h2>
          <p id="bk-dup-text">{language === 'vi' && detail ? detail : t.duplicateText}</p>
          {booking ? (
            <div className="bk-dup-code">
              <span>{t.bookingCodeLabel}</span>
              <strong>{booking.code}</strong>
            </div>
          ) : (
            <p className="bk-dup-hint">{t.duplicateLookupHint}</p>
          )}
          <div className="bk-dup-actions">
            <a
              className="sb-catering-submit"
              href={`/${language}/reservation-status${booking ? `?code=${encodeURIComponent(booking.code)}` : ''}`}
            >
              {t.duplicateView}
            </a>
            <button
              type="button"
              className="bk-dup-secondary"
              disabled={sending}
              onClick={onBookAnyway}
            >
              {sending ? t.submitting : t.duplicateBookAnyway}
            </button>
            <button type="button" className="bk-link" onClick={onClose}>
              {t.duplicateBack}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
