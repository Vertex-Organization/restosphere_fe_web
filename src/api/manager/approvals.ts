import { authenticatedRequest } from '../auth'

/** Kinds the manager decides here. Bill adjustments are not in use. */
export type ApprovalType = 'MENU_STATUS' | 'DISCOUNT' | 'PAYMENT_VOID' | 'RESERVATION' | 'CANCEL_ITEM'
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'
export type MenuStatusAsked = 'AVAILABLE' | 'SOLD_OUT' | 'DISCONTINUED'

export interface ApprovalRequest {
  id: string
  code: string
  type: ApprovalType
  status: ApprovalStatus
  targetLabel: string
  reason: string
  amount: number
  /** Only for MENU_STATUS: the status the kitchen asked the dish to move to. */
  menuStatus?: MenuStatusAsked
  requestedBy: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
  decisionNote?: string
}

interface ApprovalDto {
  id: string
  code: string
  type: string
  status: ApprovalStatus
  targetLabel: string | null
  reason: string | null
  amount: number | null
  menuStatus: MenuStatusAsked | null
  requestedBy: string
  requestedAt: string
  decidedBy: string | null
  decidedAt: string | null
  decisionNote: string | null
}

export const APPROVAL_TYPE_LABEL: Record<ApprovalType, string> = {
  MENU_STATUS: 'Đổi trạng thái món',
  DISCOUNT: 'Giảm giá',
  PAYMENT_VOID: 'Hủy giao dịch',
  RESERVATION: 'Hủy đặt bàn',
  // A waiter asks to cancel a dish the kitchen already started, finished or served.
  CANCEL_ITEM: 'Hủy món',
}

export const APPROVAL_STATUS_LABEL: Record<ApprovalStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  WITHDRAWN: 'Đã rút',
}

export const MENU_STATUS_ASKED_LABEL: Record<MenuStatusAsked, string> = {
  AVAILABLE: 'Còn bán',
  SOLD_OUT: 'Tạm hết',
  DISCONTINUED: 'Ngừng bán',
}

const SHOWN = Object.keys(APPROVAL_TYPE_LABEL)
const isShown = (type: string): type is ApprovalType => SHOWN.includes(type)

export const approveLabel = (type: ApprovalType) =>
  type === 'MENU_STATUS'
    ? 'Duyệt đổi trạng thái'
    : type === 'DISCOUNT'
      ? 'Duyệt giảm giá'
      : type === 'RESERVATION'
        ? 'Duyệt hủy đặt bàn'
        : type === 'CANCEL_ITEM'
          ? 'Duyệt hủy món'
          : 'Duyệt hủy giao dịch'

// The server requires a reason of 5 to 1000 characters for both approving and rejecting.
export function validateApprovalDecision(reason: string) {
  const text = reason.trim()
  if (text.length < 5) return 'Nhập lý do ít nhất 5 ký tự.'
  if (text.length > 1000) return 'Lý do tối đa 1000 ký tự.'
  return ''
}

/** Every pending or decided request of a shown kind; table changes have their own tab. */
export async function listApprovals(): Promise<ApprovalRequest[]> {
  const rows = await authenticatedRequest<ApprovalDto[]>('manager/approvals')
  return rows.flatMap((r) =>
    isShown(r.type)
      ? [
          {
            id: r.id,
            code: r.code,
            type: r.type,
            status: r.status,
            targetLabel: r.targetLabel ?? APPROVAL_TYPE_LABEL[r.type],
            reason: r.reason ?? '',
            amount: Number(r.amount ?? 0),
            ...(r.menuStatus ? { menuStatus: r.menuStatus } : {}),
            requestedBy: r.requestedBy,
            requestedAt: r.requestedAt,
            decidedBy: r.decidedBy ?? undefined,
            decidedAt: r.decidedAt ?? undefined,
            decisionNote: r.decisionNote ?? undefined,
          },
        ]
      : [],
  )
}

export function decideApproval(id: string, approve: boolean, reason: string) {
  const error = validateApprovalDecision(reason)
  if (error) return Promise.reject(new Error(error))
  return authenticatedRequest<unknown>(`manager/approvals/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ approve, reason: reason.trim() }),
  })
}
