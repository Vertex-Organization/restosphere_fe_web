import { useState, type FocusEvent, type FormEvent } from 'react'
import { ApiError } from '../../../api/client'
import { customerService, type MemberOffer } from '../../../api/customers/service'
import { DateInput } from './DateInput'
import { validateMember, validateMemberField, type MemberField } from './memberValidation'
import type { Language } from './siteData'

const COPY = {
  vi: {
    name: 'Họ và tên',
    phone: 'Số điện thoại',
    email: 'Email (không bắt buộc)',
    birthday: 'Ngày sinh (không bắt buộc)',
    consent: 'Tôi muốn nhận thông tin món mới và ưu đãi dành cho thành viên.',
    submit: 'Đăng ký thành viên',
    sending: 'Đang gửi…',
    done: (name: string) => `Cảm ơn ${name}! Bạn đã trở thành thành viên của nhà hàng.`,
    mailed: (email: string) => `Thư chào mừng đã được gửi tới ${email}.`,
    noEmail:
      'Bạn chưa để lại email nên sẽ không nhận thư chào mừng. Nhà hàng sẽ nhận ra bạn qua số điện thoại khi đặt bàn.',
    notMailed: 'Nhà hàng sẽ nhận ra bạn qua số điện thoại khi đặt bàn.',
    again: 'Đăng ký thêm người khác',
    failed: 'Không thể đăng ký lúc này. Vui lòng thử lại.',
    offersTitle: 'Mã giảm giá dành cho bạn',
    offersHow: (phone: string) =>
      `Khi thanh toán, đọc mã và số điện thoại ${phone} cho thu ngân. Mỗi mã dùng được một lần.`,
    noOffers:
      'Hiện chưa có mã giảm giá dành cho thành viên. Khi có mã mới, bạn chỉ cần đọc số điện thoại cho thu ngân để dùng.',
    off: 'Giảm',
    cap: (amount: string) => `tối đa ${amount}`,
    min: (amount: string) => `cho hóa đơn từ ${amount}`,
    until: (date: string) => `Hạn đến ${date}`,
  },
  en: {
    name: 'Full name',
    phone: 'Phone number',
    email: 'Email (optional)',
    birthday: 'Birthday (optional)',
    consent: 'I would like to hear about new dishes and member offers.',
    submit: 'Become a member',
    sending: 'Sending…',
    done: (name: string) => `Thank you, ${name}! You are now a member of the restaurant.`,
    mailed: (email: string) => `A welcome email is on its way to ${email}.`,
    noEmail:
      'You did not leave an email, so no welcome email will be sent. We will recognise you by your phone number when you book.',
    notMailed: 'We will recognise you by your phone number when you book.',
    again: 'Register someone else',
    failed: 'We could not register you right now. Please try again.',
    offersTitle: 'Your member discount codes',
    offersHow: (phone: string) =>
      `When you pay, tell the cashier the code and your phone number ${phone}. Each code works once.`,
    noOffers:
      'There are no member codes right now. When a new one comes out, just give the cashier your phone number to use it.',
    off: 'Save',
    cap: (amount: string) => `up to ${amount}`,
    min: (amount: string) => `on bills from ${amount}`,
    until: (date: string) => `Valid until ${date}`,
  },
} satisfies Record<Language, unknown>

/** yyyy-mm-dd of the visitor's own today; toISOString would give yesterday early in the morning. */
function localToday() {
  const now = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const money = (value: number) => `${Math.round(value).toLocaleString('vi-VN')}đ`

function describeOffer(offer: MemberOffer, t: (typeof COPY)[Language], language: Language) {
  const parts = [
    offer.mode === 'PERCENT'
      ? `${t.off} ${offer.value}%` +
        (offer.maxDiscount ? ` (${t.cap(money(offer.maxDiscount))})` : '')
      : `${t.off} ${money(offer.value)}`,
  ]
  if (offer.minSubtotal > 0) parts.push(t.min(money(offer.minSubtotal)))
  // endsAt is exclusive; show the last moment the code still works, in the restaurant's timezone.
  const last = new Date(new Date(offer.endsAt).getTime() - 1000)
  const date = last.toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
  })
  return { summary: parts.join(' '), until: t.until(date) }
}

export function MemberSignup({ language }: { language: Language }) {
  const t = COPY[language]
  const [sending, setSending] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [member, setMember] = useState<{
    name: string
    phone: string
    email?: string
    mailed: boolean
    offers: MemberOffer[]
  }>()
  const today = localToday()

  // After a field has been left (or the form submitted), keep its message in step with what is typed.
  function check(field: MemberField, value: string, always: boolean) {
    if (!always && !(field in fieldErrors)) return
    const error = validateMemberField(field, value, language, today)
    setFieldErrors((prev) => {
      const next = { ...prev }
      if (error) next[field] = error
      else delete next[field]
      return next
    })
  }
  const onBlur = (e: FocusEvent<HTMLInputElement>) =>
    check(e.currentTarget.name as MemberField, e.currentTarget.value, true)
  const onInput = (e: FormEvent<HTMLInputElement>) =>
    check(e.currentTarget.name as MemberField, e.currentTarget.value, false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const text = (key: string) => String(form.get(key) ?? '').trim()
    const values = {
      fullName: text('fullName'),
      phone: text('phone'),
      email: text('email'),
      birthday: text('birthday'),
    }
    const errors = validateMember(values, language, today)
    if (Object.keys(errors).length) {
      setFieldErrors(errors)
      setFormError('')
      const first = Object.keys(errors)[0]
      e.currentTarget.querySelector<HTMLInputElement>(`input[name="${first}"]`)?.focus()
      return
    }
    setSending(true)
    setFieldErrors({})
    setFormError('')
    try {
      const saved = await customerService.register({
        fullName: values.fullName,
        phone: values.phone,
        email: values.email || undefined,
        birthday: values.birthday || undefined,
        marketingConsent: form.get('marketingConsent') === 'on',
      })
      setMember({
        name: saved.fullName,
        phone: saved.phone,
        email: saved.email || undefined,
        mailed: saved.welcomeEmailSent === true,
        offers: saved.memberOffers ?? [],
      })
    } catch (err) {
      const byField =
        err instanceof ApiError
          ? (err.errors ?? (err.field ? { [err.field]: err.message } : {}))
          : {}
      setFieldErrors(byField)
      if (!Object.keys(byField).length) setFormError(err instanceof Error ? err.message : t.failed)
    } finally {
      setSending(false)
    }
  }

  if (member)
    return (
      <div className="sb-member-done" role="status">
        <p>{t.done(member.name)}</p>
        <span>
          {!member.email ? t.noEmail : member.mailed ? t.mailed(member.email) : t.notMailed}
        </span>
        {member.offers.length ? (
          <div className="sb-member-offers">
            <strong>{t.offersTitle}</strong>
            <ul>
              {member.offers.map((offer) => {
                const { summary, until } = describeOffer(offer, t, language)
                return (
                  <li key={offer.code}>
                    <code>{offer.code}</code>
                    <span>{summary}</span>
                    <small>{until}</small>
                  </li>
                )
              })}
            </ul>
            <span>{t.offersHow(member.phone)}</span>
          </div>
        ) : (
          <span>{t.noOffers}</span>
        )}
        <button type="button" onClick={() => setMember(undefined)}>
          {t.again}
        </button>
      </div>
    )

  const fieldError = (field: string) =>
    fieldErrors[field] && (
      <span role="alert" className="sb-member-error">
        {fieldErrors[field]}
      </span>
    )

  return (
    <form className="sb-member-form" onSubmit={submit} noValidate>
      <label>
        {t.name} *
        <input
          name="fullName"
          required
          maxLength={150}
          autoComplete="name"
          aria-invalid={!!fieldErrors.fullName}
          onBlur={onBlur}
          onInput={onInput}
        />
        {fieldError('fullName')}
      </label>
      <label>
        {t.phone} *
        <input
          name="phone"
          type="tel"
          required
          autoComplete="tel"
          placeholder="0901 234 567"
          maxLength={20}
          aria-invalid={!!fieldErrors.phone}
          onBlur={onBlur}
          onInput={onInput}
        />
        {fieldError('phone')}
      </label>
      <label>
        {t.email}
        <input
          name="email"
          type="email"
          maxLength={254}
          autoComplete="email"
          aria-invalid={!!fieldErrors.email}
          onBlur={onBlur}
          onInput={onInput}
        />
        {fieldError('email')}
      </label>
      <label>
        {t.birthday}
        <DateInput
          name="birthday"
          max={today}
          autoComplete="bday"
          aria-invalid={!!fieldErrors.birthday}
          onChange={(value) => check('birthday', value, true)}
        />
        {fieldError('birthday')}
      </label>
      <label className="sb-member-consent">
        <input name="marketingConsent" type="checkbox" />
        {t.consent}
      </label>
      {formError && (
        <p role="alert" className="sb-member-error">
          {formError}
        </p>
      )}
      <button type="submit" disabled={sending}>
        {sending ? t.sending : t.submit}
      </button>
    </form>
  )
}
