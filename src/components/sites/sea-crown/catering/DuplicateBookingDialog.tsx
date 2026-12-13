import { useEffect, useRef, useState } from 'react'
import type { ChangeGrant, ChangeTarget } from '../../../../api/reservations/types'
import type { Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'
import type { RememberedBooking } from './bookingMemory'
import { ChangeCodeStep } from './ChangeCodeStep'

type DuplicateBookingDialogProps = {
  open: boolean
  /** Server reason (Vietnamese) naming the time of the other booking. */
  detail: string
  /** Known only when the other booking was made from this tab; never fetched by phone. */
  booking?: RememberedBooking
  /** The slot the guest tried to book; it finds the booking that holds it. */
  target?: ChangeTarget
  language: Language
  onClose: () => void
  /** The guest proved the booking is theirs and may now change it. */
  onVerified: (grant: ChangeGrant) => void
}

type Step = 'notice' | 'leaving' | 'code'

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
  target,
  language,
  onClose,
  onVerified,
}: DuplicateBookingDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const t = BOOKING_COPY[language]
  const slot = slotOf(detail, language)
  const [step, setStep] = useState<Step>('notice')
  const [shownFor, setShownFor] = useState(open)
  // Every new opening starts on the notice again.
  if (open !== shownFor) {
    setShownFor(open)
    if (open) setStep('notice')
  }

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
      {open && step === 'code' && target && (
        <ChangeCodeStep
          target={target}
          language={language}
          onVerified={onVerified}
          onBack={() => setStep('notice')}
        />
      )}
      {open && step !== 'code' && (
        <div
          className={`bk-dup-panel${step === 'leaving' ? ' is-leaving' : ''}`}
          onAnimationEnd={(event) => {
            if (step === 'leaving' && event.target === event.currentTarget) setStep('code')
          }}
        >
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
          {!booking && <p className="bk-dup-hint">{t.duplicateLookupHint}</p>}
          <div className="bk-dup-actions">
            <a
              className="sb-catering-submit"
              href={`/${language}/reservation-status${booking ? `?code=${encodeURIComponent(booking.code)}` : ''}`}
            >
              {t.duplicateView}
            </a>
            {target && (
              <button
                type="button"
                className="bk-dup-secondary"
                onClick={() =>
                  setStep(
                    window.matchMedia('(prefers-reduced-motion: reduce)').matches
                      ? 'code'
                      : 'leaving',
                  )
                }
              >
                {t.duplicateChange}
              </button>
            )}
            <button type="button" className="bk-link" onClick={onClose}>
              {t.duplicateBack}
            </button>
          </div>
        </div>
      )}
    </dialog>
  )
}
