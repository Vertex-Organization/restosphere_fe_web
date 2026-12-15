import { lazy, Suspense, useEffect, useState, type CSSProperties, type FormEvent } from 'react'
import type { Dish } from '../../../../api/menu/types'
import { ApiError } from '../../../../api/client'
import {
  reservationService,
  type ReservationAvailability,
  type ReservationSettings,
} from '../../../../api/reservations/service'
import type {
  ChangeGrant,
  Reservation,
  ReservationRequest,
} from '../../../../api/reservations/types'
import { MenuIcon } from '../menu/MenuIcons'
import { usePublicRestaurant } from '../../../../api/storefront/restaurant'
import { telHref } from '../../../../api/storefront/restaurantView'
import DepositPanel from './DepositPanel'
import { DuplicateBookingDialog } from './DuplicateBookingDialog'
import { GuestTablePicker } from './GuestTablePicker'
import { overlappingBooking, rememberBooking } from './bookingMemory'
import { CrabLoader } from './CrabLoader'
import { zoneKindOf } from './zoneScenes'
import { CONTACT_FIELDS, validateContact, type ContactField } from './contactValidation'
import { clearDraft, draftExpiresAt, saveDraft, type BookingDraft } from './bookingDraft'
import {
  bookingSlots,
  hoursOn,
  isoWeekday,
  isBookableSlot,
  isLunch,
  replyBy,
  sessionRange,
  slotDate,
  type Slot,
} from './bookingSlots'
import type { Language } from '../siteData'
import { DateInput } from '../DateInput'
import { dayMonthYear, timeDayMonthYear } from '../dates'
import { BOOKING_COPY, cartGuestCoverage, cartTotal, formatMoney, type Cart } from './bookingCopy'

type BookingFormProps = {
  language: Language
  /** What the guest filled in during the last day, restored into the form. */
  draft: BookingDraft | null
  dishes: Dish[]
  cart: Cart
  guests: number
  onGuestsChange: (guests: number) => void
  onCartChange: (dishId: string, quantity: number) => void
  onCartClear: () => void
  /** The guest's own booking, verified by an emailed code on the search page, to change here. */
  grant: ChangeGrant | null
}

// three.js is loaded only when a guest opens a zone view.
// Fetched on hover or focus of a zone's view button, so the dialog usually opens without waiting.
const loadZoneViewer = () => import('./ZoneViewer')
const ZoneViewer = lazy(loadZoneViewer)

const TIME_ZONE = 'Asia/Ho_Chi_Minh'

function restaurantNow(timeZone = TIME_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  }
}

const DURATION_MINUTES = 120
// Server field names whose errors render beside their input instead of the form footer.
const SHOWN_INLINE = [
  'date',
  'time',
  'durationMinutes',
  'guests',
  'areaId',
  'name',
  'phone',
  'email',
  'note',
  'items',
  'depositPolicy',
]
const minutesOf = (slot: string) => Number(slot.slice(0, 2)) * 60 + Number(slot.slice(3))

const dayMinutes = (date: string) => (Date.parse(`${date}T00:00:00Z`) / 86_400_000) * 1440

/** Opening-hours slots that still give an hour's notice, or the large-group notice. */
function availableSlots(date: string, guests: number, settings?: ReservationSettings | null) {
  const now = restaurantNow(settings?.timezone)
  const largeGroup = !!settings && guests >= settings.largeGroupGuests
  const notice = largeGroup ? settings.largeGroupNoticeHours * 60 : 60
  const earliest = dayMinutes(now.date) + minutesOf(now.time) + notice - dayMinutes(date)
  const hours = hoursOn(date, settings)
  if (hours === 'closed') return []
  return bookingSlots(
    hours?.open ?? settings?.openMinutes,
    hours?.close ?? settings?.closeMinutes,
    DURATION_MINUTES,
  ).filter((slot) => slot.minutes >= earliest && isBookableSlot(date, slot, settings))
}

const beyondWindow = (date: string, settings?: ReservationSettings | null) =>
  !!settings?.lastBookableDate && date > settings.lastBookableDate

const closedOn = (date: string, settings?: ReservationSettings | null) =>
  settings?.closedDays?.find((d) => d.startDate <= date && date <= d.endDate)

const weeklyOff = (date: string, settings?: ReservationSettings | null) =>
  hoursOn(date, settings) === 'closed'

const defaultTime = (slots: Slot[]) =>
  slots.find((s) => s.time === '18:30')?.time ?? slots[0]?.time ?? ''

const AREA_ICON = (
  <svg
    width="28"
    height="28"
    viewBox="0 0 28 28"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect x="3" y="4" width="22" height="7" rx="2" />
    <path d="M7 8c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0" />
    <circle cx="8.5" cy="19.5" r="3.5" />
    <circle cx="19.5" cy="19.5" r="3.5" />
    <path d="M8.5 14v1.5M8.5 23.5V25M19.5 14v1.5M19.5 23.5V25" />
  </svg>
)

export function BookingForm({
  language,
  draft,
  dishes,
  cart,
  guests,
  onGuestsChange,
  onCartChange,
  onCartClear,
  grant,
}: BookingFormProps) {
  const t = BOOKING_COPY[language]
  // Hotline from Admin › Thông tin nhà hàng, shown under the done text when configured.
  const restaurant = usePublicRestaurant()
  const hotline = telHref(restaurant?.hotline)
  const [settings, setSettings] = useState<ReservationSettings | null>(null)
  // How much of the pre-ordered dishes the admin takes as deposit; the server's default is all of it.
  const depositRate = settings?.depositRatePercent ?? 100
  const today = restaurantNow(settings?.timezone).date
  // A booking being changed fills the form; otherwise what the guest typed in the last day does.
  const own = grant?.reservation
  const [date, setDate] = useState(() =>
    own ? own.date : draft && draft.date >= today ? draft.date : today,
  )
  const [picked, setTime] = useState(
    () =>
      own?.time.slice(0, 5) || draft?.time || defaultTime(availableSlots(today, guests, settings)),
  )
  const [area, setArea] = useState(own ? (own.areaId ?? '') : (draft?.areaId ?? ''))
  const [acceptedPolicy, setAcceptedPolicy] = useState(
    own ? own.items.length > 0 : (draft?.acceptedPolicy ?? false),
  )
  const [name, setName] = useState(own?.name ?? draft?.name ?? '')
  const [phone, setPhone] = useState(own?.phone ?? draft?.phone ?? '')
  const [email, setEmail] = useState(own ? (own.email ?? '') : (draft?.email ?? ''))
  const [note, setNote] = useState(own ? (own.note ?? '') : (draft?.note ?? ''))
  // The earlier booking of this draft whose deposit was never paid; cancelled before booking again.
  const [unpaid, setUnpaid] = useState(draft?.pending)
  const [restored, setRestored] = useState(draft)
  const [settingsError, setSettingsError] = useState('')
  useEffect(() => {
    let active = true
    reservationService
      .settings()
      .then((value) => {
        if (active) {
          setSettings(value)
        }
      })
      .catch((error: unknown) => {
        if (active)
          setSettingsError(
            error instanceof Error ? error.message : 'Không tải được cấu hình đặt bàn.',
          )
      })
    return () => {
      active = false
    }
  }, [])
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState('')
  const [failedField, setFailedField] = useState('')
  const fieldError = (...fields: string[]) =>
    fields.includes(failedField) ? (
      <p className="bk-error" role="alert">
        {failed}
      </p>
    ) : null
  const clearFailure = () => {
    setFailed('')
    setFailedField('')
  }
  // Contact fields are checked here before sending. A field shows its error once the guest has left
  // it or pressed submit, and the error goes away as soon as the value is fixed.
  const contactErrors = validateContact({ name, phone, email }, language)
  const [contactTouched, setContactTouched] = useState<Partial<Record<ContactField, boolean>>>({})
  const touchContact = (field: ContactField) =>
    setContactTouched((current) => (current[field] ? current : { ...current, [field]: true }))
  const contactError = (field: ContactField) =>
    contactTouched[field] && contactErrors[field] ? (
      <p className="bk-error bk-field-error" id={`bk-${field}-error`} role="alert">
        {contactErrors[field]}
      </p>
    ) : (
      fieldError(field)
    )
  const contactInvalid = (field: ContactField) =>
    (contactTouched[field] && !!contactErrors[field]) || failedField === field
  const [done, setDone] = useState<Reservation | null>(null)
  // "trong khoảng 30 phút" / "trước 10:30 ngày 16/12", fixed when the request goes through.
  const [replyText, setReplyText] = useState('')
  const [duplicate, setDuplicate] = useState<{
    request: ReservationRequest
    detail: string
  } | null>(null)
  const [copied, setCopied] = useState(false)
  // A booking the guest proved is theirs (emailed code) and is now changing in this form.
  const [editing, setEditing] = useState<{
    token: string
    code: string
    paid: boolean
    confirmed: boolean
  } | null>(() =>
    grant
      ? {
          token: grant.token,
          code: grant.reservation.code,
          paid: !!grant.reservation.deposit?.paidAt,
          confirmed: grant.reservation.status === 'CONFIRMED',
        }
      : null,
  )
  const [changed, setChanged] = useState(false)

  const slots = availableSlots(date, guests, settings)
  // Settings arrive after the first render; a picked time outside opening hours falls back to a valid slot.
  const slot =
    slots.find((s) => s.time === picked) ?? slots.find((s) => s.time === defaultTime(slots))
  const time = slot?.time ?? ''
  const lunchSlots = slots.filter(isLunch)

  // Ask which zones are already full for this date, time and party size, so a full zone cannot be
  // picked. Only a preview: the server checks again on submit, and a failed check blocks nothing.
  const slotDay = slot ? slotDate(date, slot) : ''
  const editingCode = editing?.code
  const ownPhone = own?.phone
  // An answer is kept with the query it answers, so an old answer never shows for a new choice.
  const availabilityKey = [slotDay, time, guests, editingCode ?? ''].join('|')
  const [checked, setChecked] = useState<{ key: string; value: ReservationAvailability } | null>(
    null,
  )
  const availability = checked?.key === availabilityKey ? checked.value : null
  useEffect(() => {
    if (!settings || !slotDay || !time) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      reservationService
        .availability(
          {
            date: slotDay,
            time,
            guests,
            durationMinutes: DURATION_MINUTES,
            ...(editingCode && ownPhone ? { code: editingCode, phone: ownPhone } : {}),
          },
          controller.signal,
        )
        .then((value) => setChecked({ key: availabilityKey, value }))
        .catch(() => {})
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [settings, slotDay, time, guests, editingCode, ownPhone, availabilityKey])
  const areaFull = (id: string) =>
    !!availability &&
    (availability.restaurantFull || !!availability.areas.find((a) => a.id === id)?.full)
  const restaurantFull = !!availability?.restaurantFull
  const pickedAreaFull = area !== '' && areaFull(area)
  // A zone whose tables hold fewer seats than the party can never take it, whatever the time; known
  // from settings as soon as the guest picks the party size. The server refuses it again on submit.
  const areaTooSmall = (id: string) => {
    const capacity = settings?.areas.find((a) => a.id === id)?.capacity
    return (
      (capacity != null && capacity < guests) ||
      !!availability?.areas.find((a) => a.id === id)?.tooSmall
    )
  }
  const pickedAreaTooSmall = area !== '' && areaTooSmall(area)
  const pickedAreaInfo = settings?.areas.find((a) => a.id === area)
  const [viewing, setViewing] = useState<string | null>(null)
  // Centre of the button that opened the 3D view: the dialog grows out of it and shrinks back.
  const [viewOrigin, setViewOrigin] = useState<{ x: number; y: number }>()
  const viewingArea = settings?.areas.find((a) => a.id === viewing)

  // Keep what the guest typed for a day, so a failed or abandoned deposit payment can be retried
  // without filling the form again. A finished booking saves nothing more.
  useEffect(() => {
    if (done || editing) return
    saveDraft({
      date,
      time,
      guests,
      areaId: area,
      name,
      phone,
      email,
      note,
      cart,
      acceptedPolicy,
      pending: unpaid,
    })
  }, [
    done,
    editing,
    date,
    time,
    guests,
    area,
    name,
    phone,
    email,
    note,
    cart,
    acceptedPolicy,
    unpaid,
  ])

  // Coming back from the payment or search page lands on the filled form, not the top of the page.
  useEffect(() => {
    if ((draft || grant) && window.location.hash === '#catering-booking')
      document.getElementById('catering-booking')?.scrollIntoView()
  }, [draft, grant])

  function forgetDraft() {
    clearDraft()
    setRestored(null)
    setUnpaid(undefined)
    setName('')
    setPhone('')
    setEmail('')
    setNote('')
    setAcceptedPolicy(false)
    onCartClear()
  }

  // A booking ends the draft unless a payOS link is open and unpaid. Web deposits are asked for by
  // email once reception approves, so a new booking normally has none yet. A booking dropped before
  // its deposit came in sends the guest back to the filled-in form.
  function finish(reservation: Reservation) {
    const unpaidDeposit = !!reservation.deposit && !reservation.deposit.paidAt
    if (unpaidDeposit && reservation.status !== 'PENDING') {
      setDone(null)
      setUnpaid(undefined)
      setFailed(t.depositDropped)
      return
    }
    setDone(reservation)
    const reply = replyBy(
      new Date(),
      settings?.openMinutes,
      settings?.closeMinutes,
      settings?.closedDays,
      settings?.weeklyHours,
    )
    setReplyText(
      reply.soon
        ? t.replySoon
        : t.replyBy(
            `${String(reply.at.getHours()).padStart(2, '0')}:${String(reply.at.getMinutes()).padStart(2, '0')}`,
            `${String(reply.at.getDate()).padStart(2, '0')}/${String(reply.at.getMonth() + 1).padStart(2, '0')}`,
          ),
    )
    if (unpaidDeposit && reservation.deposit?.payos) return
    clearDraft()
    setRestored(null)
    setUnpaid(undefined)
    onCartClear()
  }

  function stopEditing() {
    setEditing(null)
    forgetDraft()
  }

  async function saveChange(token: string, request: ReservationRequest) {
    setSending(true)
    clearFailure()
    try {
      const reservation = await reservationService.change(token, request)
      setEditing(null)
      setChanged(true)
      finish(reservation)
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined
      if (apiError?.status === 409 && apiError.field === 'duplicate') {
        setDuplicate({ request, detail: apiError.detail ?? '' })
        return
      }
      if (apiError?.status === 403) setEditing(null)
      setFailed(language === 'vi' && apiError?.detail ? apiError.detail : t.failed)
      setFailedField(apiError?.field ?? '')
    } finally {
      setSending(false)
    }
  }

  function bookAgain() {
    setChanged(false)
    setDone(null)
    setName('')
    setPhone('')
    setEmail('')
    setNote('')
    setAcceptedPolicy(false)
  }

  /** Before booking again, settle the earlier unpaid booking of this draft. True if it was paid. */
  async function settleUnpaid() {
    if (!unpaid) return false
    const earlier = await reservationService.lookup(unpaid.code, unpaid.phone).catch(() => null)
    if (earlier?.deposit?.paidAt) {
      finish(earlier)
      return true
    }
    if (earlier?.status === 'PENDING')
      await reservationService
        .cancel(unpaid.code, unpaid.phone, 'Khách đặt lại sau khi thanh toán cọc không thành công')
        .catch(() => null)
    setUnpaid(undefined)
    return false
  }
  const dinnerSlots = slots.filter((s) => !isLunch(s))

  const onlineAllowed = !!settings?.onlineReservations
  const chosen = dishes.filter((d) => cart[d.id])
  const total = cartTotal(cart, dishes)
  const [minCovered, maxCovered] = cartGuestCoverage(cart, dishes)
  const hasFoodInCart = chosen.some((d) => d.serves)

  function handleDateChange(nextDate: string) {
    setDate(nextDate)
    const nextSlots = availableSlots(nextDate, guests, settings)
    if (!nextSlots.some((s) => s.time === time)) setTime(defaultTime(nextSlots))
  }

  async function send(request: ReservationRequest) {
    setSending(true)
    clearFailure()
    try {
      if (await settleUnpaid()) return
      const reservation = await reservationService.create(request)
      rememberBooking({
        code: reservation.code,
        phone: reservation.phone,
        startsAt: reservation.startsAt,
        durationMinutes: reservation.durationMinutes,
      })
      setDuplicate(null)
      const unpaidDeposit =
        reservation.deposit?.payos &&
        !reservation.deposit.paidAt &&
        reservation.status === 'PENDING'
      if (unpaidDeposit) {
        setUnpaid({ code: reservation.code, phone: reservation.phone })
        saveDraft({
          date,
          time,
          guests,
          areaId: area,
          name,
          phone,
          email,
          note,
          cart,
          acceptedPolicy,
          pending: { code: reservation.code, phone: reservation.phone },
        })
      }
      finish(reservation)
    } catch (error) {
      const apiError = error instanceof ApiError ? error : undefined
      if (apiError?.status === 409 && apiError.field === 'duplicate') {
        setDuplicate({ request, detail: apiError.detail ?? '' })
        return
      }
      setDuplicate(null)
      // Server reasons are Vietnamese; the English page keeps its own generic copy.
      setFailed(language === 'vi' && apiError?.detail ? apiError.detail : t.failed)
      setFailedField(apiError?.field ?? '')
    } finally {
      setSending(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const firstInvalid = CONTACT_FIELDS.find((field) => contactErrors[field])
    if (firstInvalid) {
      setContactTouched({ name: true, phone: true, email: true })
      document.getElementById(`bk-${firstInvalid}`)?.focus()
      return
    }
    if (
      !onlineAllowed ||
      sending ||
      !slot ||
      restaurantFull ||
      pickedAreaFull ||
      pickedAreaTooSmall
    )
      return
    if (chosen.length > 0 && !acceptedPolicy) {
      setFailed(t.depositPolicyNeeded)
      setFailedField('depositPolicy')
      return
    }
    const request: ReservationRequest = {
      date: slotDate(date, slot),
      time,
      guests,
      areaId: area,
      durationMinutes: DURATION_MINUTES,
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      note: note.trim() || undefined,
      items: chosen.map((d) => ({ dishId: d.id, quantity: cart[d.id] })),
    }
    if (editing) await saveChange(editing.token, request)
    else await send(request)
  }

  async function copyBookingCode(code: string) {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback ignored if clipboard is blocked
    }
  }

  if (done?.deposit?.payos && !done.deposit.paidAt && done.status === 'PENDING') {
    return (
      <DepositPanel
        reservation={done}
        language={language}
        depositRate={depositRate}
        onPaid={finish}
        onRetry={() => setDone(null)}
      />
    )
  }

  if (done) {
    const doneItems = done.items
      .map((line) => {
        const dish = dishes.find((d) => d.id === line.dishId)
        return dish ? { dish, quantity: line.quantity } : null
      })
      .filter((entry): entry is { dish: Dish; quantity: number } => entry !== null)
    const doneTotal = doneItems.reduce((sum, { dish, quantity }) => sum + dish.price * quantity, 0)

    return (
      <div className="bk-done bk-ticket" role="status">
        <div className="bk-ticket-header">
          <div className="bk-ticket-title-group">
            <span className="bk-ticket-badge">
              <span className="bk-done-icon" aria-hidden="true">
                ✓
              </span>
              {t.doneBadge}
            </span>
            <h3>{changed ? t.editingDoneTitle : t.doneTitle}</h3>
            <p>{changed ? t.editingDoneText(done.code) : t.doneText}</p>
            {!changed && (
              <dl className="bk-done-reply">
                <div>
                  <dt>{t.doneReplyEmail}</dt>
                  <dd>{done.email || email}</dd>
                </div>
                <div>
                  <dt>{t.doneReplyTime}</dt>
                  <dd>{replyText}</dd>
                </div>
                {done.deposit && !done.deposit.paidAt && !done.deposit.payos && (
                  <div>
                    <dt>{t.doneDeposit}</dt>
                    <dd>{t.doneDepositValue(formatMoney(done.deposit.amount, language))}</dd>
                  </div>
                )}
              </dl>
            )}
            {!changed && <p className="bk-done-thanks">{t.doneThanks}</p>}
          </div>

          <div className="bk-ticket-code-box">
            <span>{t.bookingCodeLabel}</span>
            <strong>{done.code}</strong>
            <button
              type="button"
              className="bk-copy-btn"
              onClick={() => copyBookingCode(done.code)}
            >
              {copied ? `✓ ${t.copiedCode}` : t.copyCode}
            </button>
          </div>
        </div>

        <div className="bk-ticket-divider" aria-hidden="true" />

        <dl className="bk-done-details">
          <div>
            <dt>
              {t.date} & {t.time}
            </dt>
            <dd>
              {new Date(`${done.date}T12:00:00`).toLocaleDateString(
                language === 'vi' ? 'vi-VN' : 'en-GB',
                { weekday: 'long' },
              )}
              , {dayMonthYear(done.date)} · {done.time}
            </dd>
          </div>
          <div>
            <dt>{t.guests}</dt>
            <dd>
              {done.guests} {t.guestUnit}
            </dd>
          </div>
          <div>
            <dt>{t.area}</dt>
            <dd>{done.areaName}</dd>
          </div>
          <div>
            <dt>{t.doneContact}</dt>
            <dd>
              {done.name} · {done.phone}
            </dd>
          </div>
          {done.note && (
            <div>
              <dt>{t.note}</dt>
              <dd>{done.note}</dd>
            </div>
          )}
        </dl>

        {doneItems.length > 0 && (
          <div className="bk-ticket-menu">
            <h4>
              {t.preorder} ({doneItems.length})
            </h4>
            <ul>
              {doneItems.map(({ dish, quantity }) => (
                <li key={dish.id}>
                  <span className="bk-summary-dish">
                    <span className="bk-summary-thumb" aria-hidden="true">
                      {dish.imageUrl ? (
                        <img src={dish.imageUrl} alt="" />
                      ) : (
                        <MenuIcon name="dish" size={16} />
                      )}
                    </span>
                    <span>
                      {dish.name[language]} <em>× {quantity}</em>
                    </span>
                  </span>
                  <strong>{formatMoney(dish.price * quantity, language)}</strong>
                </li>
              ))}
            </ul>
            <div className="bk-ticket-total">
              <span>{t.estimate}</span>
              <strong>{formatMoney(doneTotal, language)}</strong>
            </div>
          </div>
        )}

        {/* Lookup lives in the site header now, on every page. */}
        <div className="bk-ticket-footer">
          <button type="button" className="sb-catering-submit" onClick={bookAgain}>
            {t.doneAgain}
          </button>
        </div>

        {/* Always shown, whatever was booked: the hotline, else the restaurant email, else a
            plain line. Eight copies: the track slides by half (four copies, wider than any
            screen) so the loop never shows an empty stretch; copies are hidden from screen
            readers. */}
        <div className="bk-done-hotline">
          <div className="bk-done-hotline-track">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((copy) => (
              <p key={copy} aria-hidden={copy > 0 || undefined}>
                {hotline ? (
                  <>
                    {t.doneHotline} <a href={hotline}>{restaurant?.hotline}</a>
                  </>
                ) : restaurant?.email ? (
                  <>
                    {t.doneEmailFallback}{' '}
                    <a href={`mailto:${restaurant.email}`}>{restaurant.email}</a>
                  </>
                ) : (
                  t.doneContactFallback
                )}
              </p>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <form className="bk-form" noValidate onSubmit={submit} onChange={clearFailure}>
      <div className="bk-form-top">
        {settingsError && <p role="alert">{settingsError}</p>}
        {!settings && !settingsError && (
          <p role="status">
            {language === 'vi' ? 'Đang tải cấu hình đặt bàn…' : 'Loading booking settings…'}
          </p>
        )}
        {editing && (
          <div className="bk-editing-banner" role="status">
            <p>
              <strong>{t.editingBanner(editing.code)}</strong>
              {editing.paid ? t.editingPaidRule : editing.confirmed ? t.editingConfirmedRule : null}
            </p>
            <button type="button" className="bk-link" onClick={stopEditing}>
              {t.editingCancel}
            </button>
          </div>
        )}
        {restored && !editing && (
          <div className="bk-draft-banner" role="status">
            <p>
              {unpaid ? t.draftUnpaid : t.draftRestored}{' '}
              {t.draftKeptUntil(timeDayMonthYear(draftExpiresAt(restored), settings?.timezone))}
            </p>
            <button type="button" className="bk-link" onClick={forgetDraft}>
              {t.draftForget}
            </button>
          </div>
        )}
        {settings && !onlineAllowed && (
          <p className="bk-offline-banner" role="alert">
            {t.onlineClosed}
          </p>
        )}
      </div>
      <fieldset className="bk-form-fields" disabled={!onlineAllowed}>
        <GuestTablePicker
          guests={guests}
          onChange={(value) => {
            clearFailure()
            onGuestsChange(value)
          }}
          language={language}
          error={fieldError('guests')}
        />
        <div className="bk-form-col">
          <fieldset className="bk-step">
            <legend>
              <span className="bk-step-no">1</span>
              {t.step1}
            </legend>

            <div className="sb-catering-field">
              <label htmlFor="bk-date">
                {t.date} <span>*</span>
              </label>
              <DateInput
                id="bk-date"
                min={today}
                max={settings?.lastBookableDate}
                value={date}
                onChange={handleDateChange}
              />
              {settings?.lastBookableDate && (
                <p>{t.bookingWindow(dayMonthYear(settings.lastBookableDate))}</p>
              )}
              {fieldError('date')}
            </div>

            <div className="bk-time-picker">
              <div className="bk-time-head">
                <span className="bk-label">
                  {t.time} <span className="bk-required">*</span>
                </span>
                {time && <span className="bk-time-selected">{time}</span>}
              </div>

              {!slots.length ? (
                <p className="bk-error">
                  {settings && closedOn(date, settings)
                    ? t.closedDay(dayMonthYear(date), closedOn(date, settings)?.reason ?? '')
                    : settings && weeklyOff(date, settings)
                      ? t.weeklyOff(isoWeekday(date))
                      : settings && beyondWindow(date, settings)
                        ? t.beyondWindow(dayMonthYear(settings.lastBookableDate))
                        : settings && guests >= settings.largeGroupGuests
                          ? t.largeGroupNotice(
                              settings.largeGroupGuests,
                              settings.largeGroupNoticeHours,
                            )
                          : t.noSlots}
                </p>
              ) : (
                <div className="bk-time-sessions">
                  {[
                    { label: t.lunchSession(sessionRange(lunchSlots)), group: lunchSlots },
                    { label: t.dinnerSession(sessionRange(dinnerSlots)), group: dinnerSlots },
                  ]
                    .filter(({ group }) => group.length > 0)
                    .map(({ label, group }) => (
                      <div key={label} className="bk-time-group">
                        <span className="bk-time-group-label">{label}</span>
                        <div className="bk-time-grid" role="group" aria-label={label}>
                          {group.map((s) => (
                            <button
                              key={s.minutes}
                              type="button"
                              className="bk-time-pill"
                              aria-pressed={time === s.time}
                              onClick={() => setTime(s.time)}
                            >
                              {s.time}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              )}
              {fieldError('time', 'durationMinutes')}
            </div>

            <div>
              <span className="bk-label">{t.area}</span>
              <div className="bk-area-cards" role="radiogroup" aria-label={t.area}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={area === ''}
                  className={`bk-area-card${area === '' ? ' is-selected' : ''}${restaurantFull ? ' is-full' : ''}`}
                  disabled={restaurantFull}
                  onClick={() => setArea('')}
                >
                  <strong className="bk-area-name">{t.noAreaPreference}</strong>
                  {restaurantFull && <span className="bk-area-full">{t.areaFull}</span>}
                </button>
                {settings?.areas.map((a) => {
                  const selected = area === a.id
                  const tooSmall = areaTooSmall(a.id)
                  const full = !tooSmall && areaFull(a.id)
                  const blocked = tooSmall || full
                  return (
                    <div key={a.id} className="bk-area-item">
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        // A blocked zone stays clickable only while it is the picked one, so the
                        // guest sees why the form is blocked; it cannot be picked anew.
                        disabled={blocked && !selected}
                        className={`bk-area-card${selected ? ' is-selected' : ''}${blocked ? ' is-full' : ''}`}
                        onClick={() => setArea(a.id)}
                      >
                        <div className="bk-area-card-top">
                          <span className="bk-area-icon">{AREA_ICON}</span>
                          {tooSmall ? (
                            <span className="bk-area-full">{t.areaTooSmall}</span>
                          ) : (
                            full && <span className="bk-area-full">{t.areaFull}</span>
                          )}
                        </div>
                        <strong className="bk-area-name">{a.name}</strong>
                        {a.capacity != null && (
                          <span className="bk-area-cap">
                            {t.areaCapacity(a.tables ?? 0, a.capacity)}
                          </span>
                        )}
                      </button>
                      {zoneKindOf(a.name) && (
                        <button
                          type="button"
                          className="bk-area-view"
                          onPointerEnter={() => void loadZoneViewer()}
                          onFocus={() => void loadZoneViewer()}
                          onClick={(event) => {
                            const box = event.currentTarget.getBoundingClientRect()
                            setViewOrigin({
                              x: box.left + box.width / 2,
                              y: box.top + box.height / 2,
                            })
                            // Open once the viewer code is in, so the dialog's opening animation
                            // is not held up by the download (usually already fetched on hover).
                            loadZoneViewer().then(
                              () => setViewing(a.id),
                              () => setViewing(a.id),
                            )
                          }}
                        >
                          {t.viewArea}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
              {restaurantFull ? (
                <p className="bk-error" role="alert">
                  {t.restaurantFull}
                </p>
              ) : pickedAreaTooSmall ? (
                <p className="bk-error" role="alert">
                  {t.areaTooSmallPicked(pickedAreaInfo?.capacity ?? 0, guests)}
                </p>
              ) : pickedAreaFull ? (
                <p className="bk-error" role="alert">
                  {t.areaFullPicked}
                </p>
              ) : (
                area === '' && <p className="bk-summary-note">{t.noAreaHint}</p>
              )}
              {viewingArea && (
                <Suspense
                  fallback={
                    <div
                      className="bk-zone-reveal"
                      style={
                        {
                          '--ox': `${viewOrigin?.x ?? window.innerWidth / 2}px`,
                          '--oy': `${viewOrigin?.y ?? window.innerHeight / 2}px`,
                        } as CSSProperties
                      }
                    >
                      <CrabLoader language={language} overlay />
                    </div>
                  }
                >
                  <ZoneViewer
                    language={language}
                    area={viewingArea}
                    origin={viewOrigin}
                    areas={settings?.areas ?? []}
                    // Evening bookings open on the night view.
                    night={!time || time >= '17:30'}
                    onClose={() => setViewing(null)}
                  />
                </Suspense>
              )}
              {fieldError('areaId')}
            </div>
          </fieldset>
        </div>

        <div className="bk-form-col">
          <fieldset className="bk-step">
            <legend>
              <span className="bk-step-no">2</span>
              {t.step2}
            </legend>

            <div className="bk-row">
              <div className="sb-catering-field">
                <label htmlFor="bk-name">
                  {t.name} <span>*</span>
                </label>
                <input
                  id="bk-name"
                  name="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => touchContact('name')}
                  aria-invalid={contactInvalid('name')}
                  aria-describedby={contactInvalid('name') ? 'bk-name-error' : undefined}
                  autoComplete="name"
                  placeholder={t.namePlaceholder}
                />
                {contactError('name')}
              </div>
              <div className="sb-catering-field">
                <label htmlFor="bk-phone">
                  {t.phone} <span>*</span>
                </label>
                <input
                  id="bk-phone"
                  name="phone"
                  value={phone}
                  readOnly={!!editing}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => touchContact('phone')}
                  aria-invalid={contactInvalid('phone')}
                  aria-describedby={contactInvalid('phone') ? 'bk-phone-error' : undefined}
                  type="tel"
                  autoComplete="tel"
                  placeholder={t.phonePlaceholder}
                />
                {contactError('phone')}
              </div>
            </div>

            <div className="sb-catering-field">
              <label htmlFor="bk-email">
                {t.email} <span>*</span>
              </label>
              <input
                id="bk-email"
                name="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => touchContact('email')}
                aria-invalid={contactInvalid('email')}
                aria-describedby={contactInvalid('email') ? 'bk-email-error' : undefined}
                type="email"
                required={!editing}
                autoComplete="email"
                placeholder={t.emailPlaceholder}
              />
              {contactError('email')}
            </div>

            <div className="sb-catering-field">
              <label htmlFor="bk-note">{t.note}</label>
              <textarea
                id="bk-note"
                name="note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.notePlaceholder}
              />
              {fieldError('note')}
            </div>
          </fieldset>

          <section className="bk-summary" aria-labelledby="bk-summary-title">
            <header>
              <h3 id="bk-summary-title">
                {t.preorder} ({chosen.length})
              </h3>
              {chosen.length > 0 && (
                <button type="button" className="bk-link" onClick={onCartClear}>
                  {t.clearCart}
                </button>
              )}
            </header>

            {chosen.length ? (
              <>
                <ul className="bk-summary-list">
                  {chosen.map((dish) => (
                    <li key={dish.id}>
                      <span className="bk-summary-dish">
                        <span className="bk-summary-thumb" aria-hidden="true">
                          {dish.imageUrl ? (
                            <img src={dish.imageUrl} alt="" />
                          ) : (
                            <MenuIcon name="dish" size={16} />
                          )}
                        </span>
                        <span className="bk-summary-dish-meta">
                          <span className="bk-summary-name">{dish.name[language]}</span>
                          <span className="bk-summary-unit-price">
                            {formatMoney(dish.price, language)}
                          </span>
                        </span>
                      </span>

                      <span className="bk-stepper bk-stepper--small">
                        <button
                          type="button"
                          onClick={() => onCartChange(dish.id, cart[dish.id] - 1)}
                          aria-label={`${t.remove}: ${dish.name[language]}`}
                        >
                          −
                        </button>
                        <output>{cart[dish.id]}</output>
                        <button
                          type="button"
                          onClick={() => onCartChange(dish.id, cart[dish.id] + 1)}
                          aria-label={`${t.add}: ${dish.name[language]}`}
                        >
                          +
                        </button>
                      </span>

                      <span className="bk-summary-price">
                        {formatMoney(cart[dish.id] * dish.price, language)}
                      </span>
                    </li>
                  ))}
                </ul>

                {hasFoodInCart && maxCovered > 0 && (
                  <p className={`bk-coverage-badge${maxCovered < guests * 0.7 ? ' is-low' : ''}`}>
                    <MenuIcon name="people" size={15} />
                    <span>
                      {maxCovered < guests * 0.7
                        ? t.coverageLow(guests)
                        : t.coverageGood(Math.max(1, minCovered), Math.max(minCovered, maxCovered))}
                    </span>
                  </p>
                )}

                <div className="bk-summary-totals">
                  <p className="bk-summary-total">
                    <span>{t.estimate}</span>
                    <strong>{formatMoney(total, language)}</strong>
                  </p>
                  <p className="bk-summary-per-guest">
                    <span>
                      {t.estimatePerGuest} ({guests} {t.guestUnit})
                    </span>
                    <strong>
                      {formatMoney(Math.round(total / Math.max(1, guests)), language)}
                    </strong>
                  </p>
                </div>
                <p className="bk-summary-note">{t.estimateNote}</p>
              </>
            ) : (
              <p className="bk-summary-empty">
                {t.noPreorder} <a href="#catering-preorder">{t.pickDishes}</a>.
              </p>
            )}
            {fieldError('items')}
          </section>

          {chosen.length > 0 && (
            <div className="bk-policy">
              <p className="bk-summary-note">{t.depositNotice(depositRate)}</p>
              <label className="bk-check">
                <input
                  type="checkbox"
                  checked={acceptedPolicy}
                  onChange={(event) => setAcceptedPolicy(event.target.checked)}
                />
                <span>{t.depositPolicy(depositRate)}</span>
              </label>
              {fieldError('depositPolicy')}
            </div>
          )}

          {failed && !SHOWN_INLINE.includes(failedField) && (
            <p className="bk-error" role="alert">
              {failed}
            </p>
          )}
          <div className="bk-submit-row">
            <button
              className="sb-catering-submit"
              type="submit"
              disabled={
                sending ||
                !onlineAllowed ||
                !slots.length ||
                restaurantFull ||
                pickedAreaFull ||
                pickedAreaTooSmall
              }
            >
              {editing
                ? sending
                  ? t.editingSaving
                  : t.editingSubmit
                : sending
                  ? t.submitting
                  : t.submit}
            </button>
            <p>{t.requiredHint}</p>
          </div>
        </div>
      </fieldset>
      <DuplicateBookingDialog
        open={!!duplicate}
        detail={duplicate?.detail ?? ''}
        booking={
          duplicate
            ? overlappingBooking(
                duplicate.request.phone,
                duplicate.request.date,
                duplicate.request.time,
                DURATION_MINUTES,
                settings?.timezone ?? TIME_ZONE,
              )
            : undefined
        }
        phone={duplicate?.request.phone ?? phone}
        language={language}
        onClose={() => setDuplicate(null)}
      />
    </form>
  )
}
