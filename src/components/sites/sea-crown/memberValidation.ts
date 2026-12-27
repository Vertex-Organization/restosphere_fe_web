import type { Language } from './siteData'

/** Fields of the member sign-up form, checked in the browser before anything is sent. */
export type MemberField = 'fullName' | 'phone' | 'email' | 'birthday'
export type MemberValues = Record<MemberField, string>
export type MemberErrors = Partial<Record<MemberField, string>>

const MESSAGES = {
  vi: {
    nameRequired: 'Vui lòng nhập họ và tên.',
    nameShort: 'Họ tên quá ngắn, vui lòng nhập đầy đủ họ và tên.',
    nameLong: 'Họ tên tối đa 150 ký tự.',
    nameChars: 'Họ tên chỉ gồm chữ cái và khoảng trắng, không chứa số hay ký tự đặc biệt.',
    phoneRequired: 'Vui lòng nhập số điện thoại.',
    phoneChars: 'Số điện thoại chỉ gồm chữ số (có thể bắt đầu bằng +84).',
    phoneFormat: 'Số điện thoại chưa đúng. Nhập 10 số bắt đầu bằng 0, VD: 0901 234 567.',
    emailFormat: 'Email chưa đúng định dạng, VD: ten@gmail.com.',
    emailLong: 'Email tối đa 254 ký tự.',
    birthdayFormat: 'Ngày sinh không hợp lệ.',
    birthdayFuture: 'Ngày sinh không được ở tương lai.',
    birthdayOld: 'Ngày sinh không hợp lệ, vui lòng kiểm tra lại năm sinh.',
  },
  en: {
    nameRequired: 'Please enter your full name.',
    nameShort: 'This name looks too short. Please enter your full name.',
    nameLong: 'The name can be at most 150 characters.',
    nameChars: 'The name can only contain letters and spaces.',
    phoneRequired: 'Please enter your phone number.',
    phoneChars: 'The phone number can only contain digits (optionally starting with +84).',
    phoneFormat: 'This phone number is not valid. Example: 0901 234 567.',
    emailFormat: 'This email address is not valid. Example: name@gmail.com.',
    emailLong: 'The email can be at most 254 characters.',
    birthdayFormat: 'This birthday is not a valid date.',
    birthdayFuture: 'The birthday cannot be in the future.',
    birthdayOld: 'Please check the year of birth.',
  },
} satisfies Record<Language, Record<string, string>>

// Letters of any script (Vietnamese diacritics included), spaces, and . ' - inside a name.
const NAME_CHARS = /^[\p{L}\p{M}\s.'-]+$/u
// Spaces, dots, dashes and brackets are allowed while typing; the server strips them too.
const PHONE_SEPARATORS = /[\s().-]/g
// A Vietnamese number: 0 then 9 or 10 digits, or +84 / 84 then 9 or 10 digits.
const VN_PHONE = /^(?:0|\+?84)\d{9,10}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const OLDEST_YEAR = 1900

function checkName(raw: string, m: (typeof MESSAGES)[Language]) {
  const name = raw.trim()
  if (!name) return m.nameRequired
  if (name.length > 150) return m.nameLong
  if (!NAME_CHARS.test(name)) return m.nameChars
  if (name.replace(/[\s.'-]/g, '').length < 2) return m.nameShort
}

function checkPhone(raw: string, m: (typeof MESSAGES)[Language]) {
  const phone = raw.trim().replace(PHONE_SEPARATORS, '')
  if (!phone) return m.phoneRequired
  if (!/^\+?\d+$/.test(phone)) return m.phoneChars
  if (!VN_PHONE.test(phone)) return m.phoneFormat
}

// Email is optional: only check it when the guest typed something.
function checkEmail(raw: string, m: (typeof MESSAGES)[Language]) {
  const email = raw.trim()
  if (!email) return
  if (email.length > 254) return m.emailLong
  if (!EMAIL.test(email)) return m.emailFormat
}

// Birthday is optional; the value is yyyy-mm-dd like a native date input.
function checkBirthday(raw: string, m: (typeof MESSAGES)[Language], today: string) {
  const value = raw.trim()
  if (!value) return
  const match = ISO_DATE.exec(value)
  if (!match) return m.birthdayFormat
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return m.birthdayFormat
  if (value > today) return m.birthdayFuture
  if (year < OLDEST_YEAR) return m.birthdayOld
}

/** `today` is yyyy-mm-dd; passed in so the check matches the date picker's own limit. */
export function validateMemberField(
  field: MemberField,
  value: string,
  language: Language,
  today: string,
): string | undefined {
  const m = MESSAGES[language]
  switch (field) {
    case 'fullName':
      return checkName(value, m)
    case 'phone':
      return checkPhone(value, m)
    case 'email':
      return checkEmail(value, m)
    case 'birthday':
      return checkBirthday(value, m, today)
  }
}

export function validateMember(
  values: MemberValues,
  language: Language,
  today: string,
): MemberErrors {
  const errors: MemberErrors = {}
  for (const field of Object.keys(values) as MemberField[]) {
    const error = validateMemberField(field, values[field], language, today)
    if (error) errors[field] = error
  }
  return errors
}
