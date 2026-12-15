import { useEffect, useRef, useState, type FormEvent } from 'react'
import { reservationService } from '../../../api/reservations/service'
import type {
  BookingSearch,
  BookingSearchResult,
  ChangeGrant,
} from '../../../api/reservations/types'
import { ChangeCodeStep } from './catering/ChangeCodeStep'
import { forgetSearch, handOverGrant, readSearch } from './catering/changeHandoff'
import { formatMoney } from './catering/bookingCopy'
import { dayMonthYear } from './dates'
import type { Language } from './siteData'
import './CateringPage.css'
import './catering/Booking.css'
import './ReservationStatusPage.css'

const COPY = {
  vi: {
    title: 'Tra cứu lịch đặt bàn',
    intro:
      'Nhập số điện thoại để xem mọi lịch đã đặt, hoặc nhập mã đặt bàn để mở đúng lịch đó. Muốn đổi hay hủy lịch, bạn xác thực bằng mã OTP gửi về email đã đặt.',
    label: 'Số điện thoại hoặc mã đặt bàn',
    placeholder: '0903 111 222 hoặc RS-131226-001',
    search: 'Tìm lịch',
    searching: 'Đang tìm…',
    failed: 'Chưa tra cứu được. Vui lòng thử lại.',
    empty: 'Không tìm thấy lịch nào với thông tin này.',
    found: (n: number) => `Tìm thấy ${n} lịch`,
    upcoming: 'Sắp tới',
    past: 'Đã qua',
    guests: (n: number) => `${n} khách`,
    dishCount: (n: number) => `${n} món`,
    open: 'Xem chi tiết',
    back: 'Danh sách lịch',
    detail: 'Chi tiết lịch đặt',
    code: 'Mã đặt bàn',
    codeHidden: 'Mã đầy đủ có trong email xác nhận',
    name: 'Tên khách',
    when: 'Thời gian',
    area: 'Khu vực',
    dishes: 'Món đặt trước',
    noDishes: 'Chưa đặt món trước',
    deposit: 'Tiền cọc',
    depositPaid: 'đã nhận',
    depositDue: 'chưa nhận',
    depositWaiting: 'chờ nhà hàng duyệt, link cọc sẽ gửi qua email',
    depositBy: (when: string) => `chưa nhận, hạn chuyển ${when}`,
    payDeposit: 'Thanh toán cọc',
    change: 'Đổi thông tin lịch đặt',
    cancel: 'Hủy lịch',
    pastNote: 'Lịch đã qua nên không đổi hay hủy được.',
    reasonTitle: 'Hủy lịch đặt bàn',
    reasonText: 'Cho nhà hàng biết lý do để phục vụ bạn tốt hơn lần sau.',
    reasonLabel: 'Lý do hủy',
    reasonConfirm: 'Xác nhận hủy',
    reasonSending: 'Đang hủy…',
    keep: 'Giữ lịch',
    cancelled: (when: string) => `Đã hủy lịch lúc ${when}.`,
  },
  en: {
    title: 'Find your booking',
    intro:
      'Enter your phone number to see all your bookings, or your booking code to open that one. To change or cancel, confirm with a one-time code sent to the email you booked with.',
    label: 'Phone number or booking code',
    placeholder: '0903 111 222 or RS-131226-001',
    search: 'Search',
    searching: 'Searching…',
    failed: 'We could not search right now. Please try again.',
    empty: 'No booking matches this search.',
    found: (n: number) => `${n} booking${n === 1 ? '' : 's'} found`,
    upcoming: 'Upcoming',
    past: 'Past',
    guests: (n: number) => `${n} guest${n === 1 ? '' : 's'}`,
    dishCount: (n: number) => `${n} dish${n === 1 ? '' : 'es'}`,
    open: 'View details',
    back: 'All bookings',
    detail: 'Booking details',
    code: 'Booking code',
    codeHidden: 'The full code is in your confirmation email',
    name: 'Guest',
    when: 'Time',
    area: 'Area',
    dishes: 'Pre-ordered dishes',
    noDishes: 'No dishes pre-ordered',
    deposit: 'Deposit',
    depositPaid: 'received',
    depositDue: 'not received',
    depositWaiting: 'awaiting approval, the payment link will be emailed',
    depositBy: (when: string) => `not received, due ${when}`,
    payDeposit: 'Pay deposit',
    change: 'Change my booking',
    cancel: 'Cancel booking',
    pastNote: 'This booking has passed and can no longer be changed or cancelled.',
    reasonTitle: 'Cancel this booking',
    reasonText: 'Tell us why so we can do better next time.',
    reasonLabel: 'Reason',
    reasonConfirm: 'Cancel booking',
    reasonSending: 'Cancelling…',
    keep: 'Keep booking',
    cancelled: (when: string) => `Booking for ${when} cancelled.`,
  },
}

const STATUS: Record<string, { vi: string; en: string; tone: string }> = {
  PENDING: { vi: 'Chờ xác nhận', en: 'Awaiting confirmation', tone: 'wait' },
  CONFIRMED: { vi: 'Đã xác nhận', en: 'Confirmed', tone: 'ok' },
  ARRIVED: { vi: 'Khách đã đến', en: 'Arrived', tone: 'ok' },
  SEATED: { vi: 'Đang phục vụ', en: 'Seated', tone: 'ok' },
  COMPLETED: { vi: 'Hoàn tất', en: 'Completed', tone: 'done' },
  REJECTED: { vi: 'Từ chối', en: 'Declined', tone: 'off' },
  CANCELLED: { vi: 'Đã hủy', en: 'Cancelled', tone: 'off' },
  NO_SHOW: { vi: 'Không đến', en: 'No-show', tone: 'off' },
}

type Purpose = 'change' | 'cancel'

function weekday(date: string, language: Language) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-GB', {
    weekday: 'long',
  })
}

// "14:30 16/12" in the guest's local time.
function dueLabel(iso: string) {
  const d = new Date(iso)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(d.getHours())}:${two(d.getMinutes())} ${two(d.getDate())}/${two(d.getMonth() + 1)}`
}

function StatusBadge({ status, language }: { status: string; language: Language }) {
  const known = STATUS[status]
  return (
    <span className={`rs-status is-${known?.tone ?? 'wait'}`}>
      {known ? known[language] : status}
    </span>
  )
}

/** First query: a search handed over by the duplicate notice, or an older ?code= link. */
function firstQuery() {
  return readSearch() || new URLSearchParams(window.location.search).get('code') || ''
}

/**
 * Public booking search. A phone shows all its bookings (codes and personal details hidden, since
 * anyone may type a phone); a code opens that booking. Changing or cancelling needs the emailed
 * code; a verified change continues in the booking form.
 */
export default function ReservationStatusPage({ language }: { language: Language }) {
  const t = COPY[language]
  const [query, setQuery] = useState(firstQuery)
  const [searching, setSearching] = useState(false)
  const [error, setError] = useState('')
  const [found, setFound] = useState<BookingSearch | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [verifying, setVerifying] = useState<Purpose | null>(null)
  const [cancelToken, setCancelToken] = useState('')
  const [reason, setReason] = useState('')
  const [cancelling, setCancelling] = useState(false)
  const [cancelError, setCancelError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  const arrivalQuery = useRef(query)

  async function search(value: string, keepSelected?: string) {
    if (!value.trim()) return
    setSearching(true)
    setError('')
    try {
      const result = await reservationService.search(value)
      setFound(result)
      setSelected(
        result.byCode || result.results.length === 1
          ? (result.results[0]?.ref ?? null)
          : (keepSelected ?? null),
      )
    } catch (failure) {
      setFound(null)
      setError(failure instanceof Error ? failure.message : t.failed)
    } finally {
      setSearching(false)
    }
  }

  // A search handed over from the booking form runs at once.
  useEffect(() => {
    forgetSearch()
    const value = arrivalQuery.current
    if (!value) return
    let active = true
    reservationService
      .search(value)
      .then((result) => {
        if (!active) return
        setFound(result)
        if (result.byCode || result.results.length === 1)
          setSelected(result.results[0]?.ref ?? null)
      })
      .catch((failure: unknown) => {
        if (active) setError(failure instanceof Error ? failure.message : t.failed)
      })
    return () => {
      active = false
    }
  }, [t.failed])

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    const open = verifying !== null
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [verifying])

  function submit(event: FormEvent) {
    event.preventDefault()
    setNotice('')
    void search(query)
  }

  const results = found?.results ?? []
  const booking = results.find((r) => r.ref === selected) ?? null
  const upcoming = results.filter((r) => r.upcoming)
  const past = results.filter((r) => !r.upcoming)

  function closeDialog() {
    setVerifying(null)
    setCancelToken('')
    setReason('')
    setCancelError('')
  }

  function verified(grant: ChangeGrant) {
    if (verifying === 'change') {
      handOverGrant(grant)
      window.location.assign(`/${language}/catering#catering-booking`)
      return
    }
    setCancelToken(grant.token)
  }

  async function confirmCancel(event: FormEvent) {
    event.preventDefault()
    if (!booking) return
    setCancelling(true)
    setCancelError('')
    try {
      await reservationService.cancelWithCode(cancelToken, reason)
      closeDialog()
      setNotice(t.cancelled(`${booking.time.slice(0, 5)} ${dayMonthYear(booking.date)}`))
      await search(query, booking.ref)
    } catch (failure) {
      setCancelError(failure instanceof Error ? failure.message : t.failed)
    } finally {
      setCancelling(false)
    }
  }

  const card = (r: BookingSearchResult) => (
    <li key={r.ref}>
      <button
        type="button"
        className={`rs-card${r.upcoming ? '' : ' is-past'}`}
        aria-label={`${t.open}: ${r.time.slice(0, 5)} ${dayMonthYear(r.date)}`}
        onClick={() => {
          setNotice('')
          setSelected(r.ref)
        }}
      >
        <span className="rs-card-date">
          <strong>{r.time.slice(0, 5)}</strong>
          <span>{dayMonthYear(r.date)}</span>
          <em>{weekday(r.date, language)}</em>
        </span>
        <span className="rs-card-body">
          <span className="rs-card-line">
            <StatusBadge status={r.status} language={language} />
            <span className="rs-card-code">{r.code}</span>
          </span>
          <span className="rs-card-meta">
            {[t.guests(r.guests), r.areaName, r.items.length > 0 ? t.dishCount(r.items.length) : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
        <span className="rs-card-go" aria-hidden="true">
          ›
        </span>
      </button>
    </li>
  )

  return (
    <main id="main-content" className="sb-legal-page rs-page" lang={language}>
      <div className="rs-content">
        <h1>{t.title}</h1>
        <p className="rs-intro">{t.intro}</p>

        <form className="rs-search" noValidate onSubmit={submit}>
          <div className="sb-catering-field">
            <label htmlFor="rs-query">{t.label}</label>
            <div className="rs-search-row">
              <input
                id="rs-query"
                type="search"
                placeholder={t.placeholder}
                value={query}
                aria-invalid={!!error}
                aria-describedby={error ? 'rs-error' : undefined}
                onChange={(event) => setQuery(event.target.value)}
              />
              <button
                type="submit"
                className="sb-catering-submit"
                disabled={searching || !query.trim()}
              >
                {searching ? t.searching : t.search}
              </button>
            </div>
          </div>
          {error && (
            <p id="rs-error" className="rs-error" role="alert">
              {error}
            </p>
          )}
        </form>

        {notice && (
          <p className="rs-notice" role="status">
            {notice}
          </p>
        )}

        {found && results.length === 0 && (
          <p className="rs-empty" role="status">
            {t.empty}
          </p>
        )}

        {found && results.length > 0 && !booking && (
          <section className="rs-results" aria-live="polite">
            <p className="rs-count">{t.found(results.length)}</p>
            {upcoming.length > 0 && (
              <>
                <h2 className="rs-group">{t.upcoming}</h2>
                <ul className="rs-list">{upcoming.map(card)}</ul>
              </>
            )}
            {past.length > 0 && (
              <>
                <h2 className="rs-group">{t.past}</h2>
                <ul className="rs-list">{past.map(card)}</ul>
              </>
            )}
          </section>
        )}

        {booking && (
          <section className="rs-detail" aria-labelledby="rs-detail-title">
            {!found?.byCode && results.length > 1 && (
              <button type="button" className="bk-link rs-back" onClick={() => setSelected(null)}>
                ‹ {t.back}
              </button>
            )}
            <header className="rs-detail-head">
              <div>
                <h2 id="rs-detail-title">{t.detail}</h2>
                <StatusBadge status={booking.status} language={language} />
              </div>
              <div className="rs-detail-slot">
                <strong>{booking.time.slice(0, 5)}</strong>
                <span>{dayMonthYear(booking.date)}</span>
                <em>{weekday(booking.date, language)}</em>
              </div>
            </header>
            <dl className="rs-facts">
              <div>
                <dt>{t.code}</dt>
                <dd>
                  {booking.code}
                  {!found?.byCode && <small>{t.codeHidden}</small>}
                </dd>
              </div>
              <div>
                <dt>{t.name}</dt>
                <dd>{booking.name}</dd>
              </div>
              <div>
                <dt>{t.when}</dt>
                <dd>
                  {booking.time.slice(0, 5)} · {dayMonthYear(booking.date)} ·{' '}
                  {t.guests(booking.guests)}
                </dd>
              </div>
              {booking.areaName && (
                <div>
                  <dt>{t.area}</dt>
                  <dd>{booking.areaName}</dd>
                </div>
              )}
              <div>
                <dt>{t.dishes}</dt>
                <dd>
                  {booking.items.length === 0 ? (
                    t.noDishes
                  ) : (
                    <ul className="rs-dishes">
                      {booking.items.map((item) => (
                        <li key={item.name}>
                          <span>{item.name}</span>
                          <span>× {item.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </dd>
              </div>
              {!!booking.depositAmount && (
                <div>
                  <dt>{t.deposit}</dt>
                  <dd>
                    {formatMoney(booking.depositAmount, language)} ·{' '}
                    {booking.depositPaid
                      ? t.depositPaid
                      : booking.depositDueAt
                        ? t.depositBy(dueLabel(booking.depositDueAt))
                        : booking.status === 'PENDING'
                          ? t.depositWaiting
                          : t.depositDue}
                    {!booking.depositPaid && booking.depositUrl && (
                      <a className="sb-catering-submit rs-pay" href={booking.depositUrl}>
                        {t.payDeposit}
                      </a>
                    )}
                  </dd>
                </div>
              )}
            </dl>
            {booking.upcoming ? (
              <div className="rs-actions">
                {booking.changeable ? (
                  <button
                    type="button"
                    className="sb-catering-submit"
                    onClick={() => setVerifying('change')}
                  >
                    {t.change}
                  </button>
                ) : (
                  booking.changeBlockedReason && (
                    <p className="rs-blocked">{booking.changeBlockedReason}</p>
                  )
                )}
                {booking.cancellable && (
                  <button
                    type="button"
                    className="rs-cancel"
                    onClick={() => setVerifying('cancel')}
                  >
                    {t.cancel}
                  </button>
                )}
              </div>
            ) : (
              <p className="rs-blocked">{t.pastNote}</p>
            )}
          </section>
        )}
      </div>

      <dialog
        ref={dialog}
        className="bk-dup-dialog"
        aria-labelledby="bk-dup-title"
        onClose={closeDialog}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeDialog()
        }}
      >
        {verifying && booking && !cancelToken && (
          <ChangeCodeStep
            target={{ ref: booking.ref, purpose: verifying }}
            language={language}
            onVerified={verified}
            onBack={closeDialog}
          />
        )}
        {verifying === 'cancel' && cancelToken && (
          <form className="bk-dup-panel rs-reason" onSubmit={confirmCancel}>
            <h2 id="bk-dup-title">{t.reasonTitle}</h2>
            <p>{t.reasonText}</p>
            <textarea
              aria-label={t.reasonLabel}
              value={reason}
              rows={3}
              maxLength={1000}
              placeholder={t.reasonLabel}
              aria-invalid={!!cancelError}
              onChange={(event) => setReason(event.target.value)}
            />
            {cancelError && (
              <p className="bk-otp-error" role="alert">
                {cancelError}
              </p>
            )}
            <button
              type="submit"
              className="sb-catering-submit rs-cancel-confirm"
              disabled={cancelling || !reason.trim()}
            >
              {cancelling ? t.reasonSending : t.reasonConfirm}
            </button>
            <button type="button" className="bk-link" onClick={closeDialog}>
              {t.keep}
            </button>
          </form>
        )}
      </dialog>
    </main>
  )
}
