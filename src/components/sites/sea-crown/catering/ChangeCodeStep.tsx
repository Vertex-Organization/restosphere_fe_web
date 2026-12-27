import { useEffect, useRef, useState } from 'react'
import { reservationService } from '../../../../api/reservations/service'
import type { ChangeGrant, ChangeTarget } from '../../../../api/reservations/types'
import type { Language } from '../siteData'
import { BOOKING_COPY } from './bookingCopy'

const CODE_LENGTH = 6

/**
 * Second step of the duplicate notice: the guest asks for a one-time code mailed to the booking's
 * email and types it in. Six digits are checked at once, so the step needs one field and one button.
 */
export function ChangeCodeStep({
  target,
  language,
  onVerified,
  onBack,
}: {
  target: ChangeTarget
  language: Language
  onVerified: (grant: ChangeGrant) => void
  onBack: () => void
}) {
  const t = BOOKING_COPY[language]
  const [code, setCode] = useState('')
  const [email, setEmail] = useState('')
  const [wait, setWait] = useState(0)
  const [sending, setSending] = useState(false)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (wait <= 0) return
    const tick = setTimeout(() => setWait((s) => s - 1), 1000)
    return () => clearTimeout(tick)
  }, [wait])

  async function send() {
    if (sending || wait > 0) return
    setSending(true)
    setError('')
    try {
      const sent = await reservationService.sendChangeCode(target)
      setEmail(sent.email)
      setWait(sent.resendAfterSeconds)
      setCode('')
      input.current?.focus()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t.changeCodeFailed)
      const seconds = /(\d+) giây/.exec(failure instanceof Error ? failure.message : '')
      if (seconds) setWait(Number(seconds[1]))
    } finally {
      setSending(false)
    }
  }

  async function check(value: string) {
    setChecking(true)
    setError('')
    try {
      onVerified(await reservationService.verifyChangeCode(target, value))
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t.changeCodeFailed)
      setCode('')
      input.current?.focus()
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="bk-dup-panel bk-otp-panel">
      <span className="bk-otp-icon" aria-hidden="true">
        <svg
          width="30"
          height="30"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      </span>
      <h2 id="bk-dup-title">{t.changeCodeTitle}</h2>
      <p id="bk-dup-text">{t.changeCodeIntro}</p>
      <div className="bk-otp-row">
        <input
          ref={input}
          className="bk-otp-input"
          aria-label={t.changeCodeLabel}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={CODE_LENGTH}
          placeholder="••••••"
          value={code}
          disabled={!email || checking}
          aria-invalid={!!error}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
            setCode(digits)
            setError('')
            if (digits.length === CODE_LENGTH) void check(digits)
          }}
        />
        <button
          type="button"
          className="sb-catering-submit bk-otp-send"
          disabled={sending || wait > 0}
          onClick={send}
        >
          {sending ? t.changeCodeSending : wait > 0 ? t.changeCodeResend(wait) : t.changeCodeSend}
        </button>
      </div>
      {error ? (
        <p className="bk-otp-error" role="alert">
          {error}
        </p>
      ) : checking ? (
        <p className="bk-otp-note" role="status">
          {t.changeCodeChecking}
        </p>
      ) : (
        <p className="bk-otp-note">{email ? t.changeCodeCheckEmail(email) : t.changeCodeHint}</p>
      )}
      <button type="button" className="bk-link" onClick={onBack}>
        {t.changeCodeBack}
      </button>
    </div>
  )
}
