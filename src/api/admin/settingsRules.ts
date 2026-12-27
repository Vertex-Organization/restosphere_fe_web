import type { AdminSettings } from './types'

type Billing = AdminSettings['billing']

export const BANK_FIELDS: {
  key: 'bankAccount' | 'bankBin' | 'bankName' | 'bankAccountName'
  label: string
  hint: string
  max: number
  numeric?: boolean
}[] = [
  { key: 'bankName', label: 'Tên ngân hàng', hint: 'Ví dụ: Vietcombank.', max: 100 },
  {
    key: 'bankBin',
    label: 'Mã BIN ngân hàng',
    hint: 'Mã 6 chữ số theo napas, ví dụ Vietcombank là 970436.',
    max: 6,
    numeric: true,
  },
  {
    key: 'bankAccount',
    label: 'Số tài khoản',
    hint: 'Từ 6 đến 20 chữ số.',
    max: 20,
    numeric: true,
  },
  {
    key: 'bankAccountName',
    label: 'Tên chủ tài khoản',
    hint: 'Viết như trên tài khoản ngân hàng.',
    max: 100,
  },
]

export const trimBank = (billing: Billing): Billing => ({
  ...billing,
  bankAccount: (billing.bankAccount ?? '').trim(),
  bankBin: (billing.bankBin ?? '').trim(),
  bankName: (billing.bankName ?? '').trim(),
  bankAccountName: (billing.bankAccountName ?? '').trim(),
})

export function bankError(raw: Billing): string {
  const billing = trimBank(raw)
  if (billing.bankAccount && !/^\d{6,20}$/.test(billing.bankAccount))
    return 'Số tài khoản gồm 6 đến 20 chữ số.'
  if (billing.bankBin && !/^\d{6}$/.test(billing.bankBin))
    return 'Mã BIN ngân hàng gồm đúng 6 chữ số.'
  if (billing.bankAccount && !billing.bankBin)
    return 'Nhập mã BIN ngân hàng để tạo được mã QR chuyển khoản.'
  return ''
}

export function earlyCheckInError(minutes: number): string {
  return Number.isInteger(minutes) && minutes >= 0 && minutes <= 180
    ? ''
    : 'Thời gian đón khách sớm là số nguyên từ 0 đến 180 phút.'
}

export function preorderLeadError(minutes: number): string {
  return Number.isInteger(minutes) && minutes >= 10 && minutes <= 180
    ? ''
    : 'Thời gian bếp làm món đặt trước là số nguyên từ 10 đến 180 phút.'
}
