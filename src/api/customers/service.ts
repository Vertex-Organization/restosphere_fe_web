import { ApiError, apiRequest } from '../client'

export interface MemberRegistration {
  fullName: string
  phone: string
  email?: string
  birthday?: string
  marketingConsent: boolean
}

/** A member-only discount code the new member can use right away at the cashier. */
export interface MemberOffer {
  code: string
  mode: 'PERCENT' | 'AMOUNT'
  value: number
  minSubtotal: number
  maxDiscount?: number | null
  /** Exclusive end of the validity window (ISO instant). */
  endsAt: string
}

export interface Member extends MemberRegistration {
  id: string
  status: 'ACTIVE' | 'LOCKED'
  /** True only when the server actually queued the welcome email. */
  welcomeEmailSent?: boolean
  /** Only on registration: member codes valid right now. */
  memberOffers?: MemberOffer[] | null
}

export const customerService = {
  async register(body: MemberRegistration): Promise<Member> {
    try {
      return await apiRequest<Member>('customers/register', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    } catch (error) {
      // 409 carries a customer-safe Vietnamese reason; 400 detail is Spring's English default.
      if (error instanceof ApiError && error.detail && error.status === 409)
        throw new ApiError(error.status, error.detail, error.detail, error.field)
      throw error
    }
  },
}
