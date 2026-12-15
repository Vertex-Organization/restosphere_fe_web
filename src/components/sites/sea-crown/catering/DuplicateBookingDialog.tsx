import { useEffect, useRef } from 'react'
import type { Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'
import type { RememberedBooking } from './bookingMemory'
import { handOverSearch } from './changeHandoff'

type DuplicateBookingDialogProps = {
  open: boolean
  /** Server reason (Vietnamese) naming the time of the other booking. */
  detail: string
  /** Known only when the other booking was made from this tab; never fetched by phone. */
  booking?: RememberedBooking
  /** The phone the guest typed; the search page opens with its bookings. */
  phone: string
  language: Language
  onClose: () => void
}

/** The other booking's "HH:mm dd/MM/yyyy", read from the server's reason. */
function slotOf(detail: string, language: Language) {
  const match = /(\d{2}:\d{2}) (\d{2})\/(\d{2})\/(\d{4})/.exec(detail)
  if (!match) return null
  const [, time, day, month, year] = match
  const weekday = new Date(`${year}-${month}-${day}T12:00:00`).toLocaleDateString(
    language === 'vi' ? 'vi-VN' : 'en-GB',
    { weekday: 'long' },
  )
  return { time, date: `${day}/${month}/${year}`, weekday }
}

/** Centred notice when the phone already holds a booking in the chosen slot; a second one is refused. */
export function DuplicateBookingDialog({
  open,
  detail,
  booking,
  phone,
  language,
  onClose,
}: DuplicateBookingDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = BOOKING_COPY[language]
  const slot = slotOf(detail, language)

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
          {slot ? (
            <div className="bk-dup-slot" aria-label={t.duplicateExisting}>
              <span className="bk-dup-slot-label">{t.duplicateExisting}</span>
              <div className="bk-dup-slot-row">
                <div>
                  <span>{t.duplicateTimeLabel}</span>
                  <strong>{slot.time}</strong>
                </div>
                <div>
                  <span>{t.duplicateDateLabel}</span>
                  <strong>{slot.date}</strong>
                  <em>{slot.weekday}</em>
                </div>
              </div>
              {booking && (
                <p className="bk-dup-slot-code">
                  {t.bookingCodeLabel}: <strong>{booking.code}</strong>
                </p>
              )}
            </div>
          ) : (
            <p>{language === 'vi' && detail ? detail : t.duplicateText}</p>
          )}
          <p id="bk-dup-text" className="bk-dup-rule">
            {t.duplicateRule}
          </p>
          <div className="bk-dup-actions">
            <a
              className="sb-catering-submit"
              href={`/${language}/reservation-status`}
              onClick={() => handOverSearch(booking?.code ?? phone)}
            >
              {t.duplicateView}
            </a>
            <button type="button" className="bk-link" onClick={onClose}>
              {t.duplicateBack}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
