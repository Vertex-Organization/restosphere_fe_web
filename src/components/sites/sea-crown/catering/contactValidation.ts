import type { Language } from '../siteData'

/** The guest's contact fields in the booking form, checked before anything is sent. */
export type ContactField = 'name' | 'phone' | 'email'
export type ContactErrors = Partial<Record<ContactField, string>>

export const CONTACT_FIELDS: ContactField[] = ['name', 'phone', 'email']

const MESSAGES = {
  vi: {
    nameRequired: 'Vui lòng nhập họ và tên người đặt.',
    nameShort: 'Họ tên quá ngắn, vui lòng nhập đầy đủ họ và tên.',
    nameLong: 'Họ tên tối đa 150 ký tự.',
    nameChars: 'Họ tên chỉ gồm chữ cái và khoảng trắng, không chứa số hay ký tự đặc biệt.',
    phoneRequired: 'Vui lòng nhập số điện thoại liên hệ.',
    phoneChars: 'Số điện thoại chỉ gồm chữ số (có thể bắt đầu bằng +84).',
    phoneFormat: 'Số điện thoại chưa đúng. Nhập 10 số bắt đầu bằng 0, VD: 0901 234 567.',
    emailRequired: 'Vui lòng nhập email để nhận xác nhận đặt bàn.',
    emailFormat: 'Email chưa đúng định dạng, VD: ten@gmail.com.',
    emailLong: 'Email tối đa 254 ký tự.',
  },
  en: {
    nameRequired: 'Please enter the name for the booking.',
    nameShort: 'This name looks too short. Please enter your full name.',
    nameLong: 'The name can be at most 150 characters.',
    nameChars: 'The name can only contain letters and spaces.',
    phoneRequired: 'Please enter a contact phone number.',
    phoneChars: 'The phone number can only contain digits (optionally starting with +84).',
    phoneFormat: 'This phone number is not valid. Example: 0901 234 567.',
    emailRequired: 'Please enter an email to receive the booking confirmation.',
    emailFormat: 'This email address is not valid. Example: name@gmail.com.',
    emailLong: 'The email can be at most 254 characters.',
  },
} satisfies Record<Language, Record<string, string>>

// Letters of any script (Vietnamese diacritics included), spaces, and . ' - inside a name.
const NAME_CHARS = /^[\p{L}\p{M}\s.'-]+$/u
// Spaces, dots, dashes and brackets are allowed while typing; the server strips them too.
const PHONE_SEPARATORS = /[\s().-]/g
// A Vietnamese number: 0 then 9 or 10 digits, or +84 / 84 then 9 or 10 digits.
const VN_PHONE = /^(?:0|\+?84)\d{9,10}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function validateContact(
  values: Record<ContactField, string>,
  language: Language,
): ContactErrors {
  const m = MESSAGES[language]
  const errors: ContactErrors = {}

  const name = values.name.trim()
  if (!name) errors.name = m.nameRequired
  else if (name.length > 150) errors.name = m.nameLong
  else if (!NAME_CHARS.test(name)) errors.name = m.nameChars
  else if (name.replace(/[\s.'-]/g, '').length < 2) errors.name = m.nameShort

  const phone = values.phone.trim().replace(PHONE_SEPARATORS, '')
  if (!phone) errors.phone = m.phoneRequired
  else if (!/^\+?\d+$/.test(phone)) errors.phone = m.phoneChars
  else if (!VN_PHONE.test(phone)) errors.phone = m.phoneFormat

  const email = values.email.trim()
  if (!email) errors.email = m.emailRequired
  else if (email.length > 254) errors.email = m.emailLong
  else if (!EMAIL.test(email)) errors.email = m.emailFormat

  return errors
}
