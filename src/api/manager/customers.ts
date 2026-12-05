import { authenticatedRequest } from '../auth'

export type CustomerStatus = 'ACTIVE' | 'LOCKED'

export interface Customer {
  id: string
  fullName: string
  phone: string
  email: string | null
  birthday: string | null
  marketingConsent: boolean
  note: string | null
  status: CustomerStatus
  createdAt: string
  reservationCount: number
  lastVisitAt: string | null
}
export interface CustomerPage {
  items: Customer[]
  page: number
  totalItems: number
  totalPages: number
}
export interface CustomerInput {
  fullName: string
  phone: string
  email: string
  birthday: string
  marketingConsent: boolean
  note: string
}

export const CUSTOMER_PAGE_SIZE = 10
const PHONE = /^\+?[0-9 ().-]{8,20}$/
const EMAIL = /^\S+@\S+\.\S+$/

/** Mirrors the server limits so most mistakes are caught before the request. */
export function validateCustomer(
  input: CustomerInput,
): { field: keyof CustomerInput; message: string } | null {
  const name = input.fullName.trim()
  if (!name || name.length > 150)
    return { field: 'fullName', message: 'Họ tên bắt buộc, tối đa 150 ký tự.' }
  if (!PHONE.test(input.phone.trim()))
    return { field: 'phone', message: 'Số điện thoại không hợp lệ.' }
  if (input.email.trim() && (input.email.trim().length > 254 || !EMAIL.test(input.email.trim())))
    return { field: 'email', message: 'Email không hợp lệ.' }
  if (input.birthday && input.birthday > new Date().toISOString().slice(0, 10))
    return { field: 'birthday', message: 'Ngày sinh không hợp lệ.' }
  if (input.note.length > 1000) return { field: 'note', message: 'Ghi chú tối đa 1000 ký tự.' }
  return null
}

const body = (input: CustomerInput) =>
  JSON.stringify({
    fullName: input.fullName.trim(),
    phone: input.phone.trim(),
    email: input.email.trim() || null,
    birthday: input.birthday || null,
    marketingConsent: input.marketingConsent,
    note: input.note.trim() || null,
  })

export const customerAdmin = {
  list(q: { query: string; status: CustomerStatus | ''; page: number }, signal?: AbortSignal) {
    const params = new URLSearchParams({ page: String(q.page), size: String(CUSTOMER_PAGE_SIZE) })
    if (q.query.trim()) params.set('q', q.query.trim())
    if (q.status) params.set('status', q.status)
    return authenticatedRequest<CustomerPage>(`manager/customers?${params}`, { signal })
  },
  create: (input: CustomerInput) =>
    authenticatedRequest<Customer>('manager/customers', { method: 'POST', body: body(input) }),
  update: (id: string, input: CustomerInput) =>
    authenticatedRequest<Customer>(`manager/customers/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: body(input),
    }),
  setStatus: (id: string, status: CustomerStatus) =>
    authenticatedRequest<Customer>(`manager/customers/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
}
