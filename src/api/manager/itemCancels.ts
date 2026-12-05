import { authenticatedRequest } from '../auth'

export type ItemCancelStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'

export interface ItemCancelRequest {
  id: string
  code: string
  status: ItemCancelStatus
  targetLabel: string
  reason: string
  amount: number
  requestedBy: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
  decisionNote?: string
}

interface ApprovalDto {
  id: string
  code: string
  status: ItemCancelStatus
  targetLabel: string | null
  reason: string | null
  amount: number | null
  requestedBy: string
  requestedAt: string
  decidedBy: string | null
  decidedAt: string | null
  decisionNote: string | null
}

export const ITEM_CANCEL_STATUS_LABEL: Record<ItemCancelStatus, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Đã từ chối',
  WITHDRAWN: 'Đã rút',
}

// The server requires a reason of 5 to 1000 characters for both approving and rejecting.
export function validateItemCancelDecision(reason: string) {
  const text = reason.trim()
  if (text.length < 5) return 'Nhập lý do ít nhất 5 ký tự.'
  if (text.length > 1000) return 'Lý do tối đa 1000 ký tự.'
  return ''
}

export async function listItemCancels(): Promise<ItemCancelRequest[]> {
  const rows = await authenticatedRequest<ApprovalDto[]>('manager/approvals?type=CANCEL_ITEM')
  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    status: r.status,
    targetLabel: r.targetLabel ?? 'Món đã gọi',
    reason: r.reason ?? '',
    amount: Number(r.amount ?? 0),
    requestedBy: r.requestedBy,
    requestedAt: r.requestedAt,
    decidedBy: r.decidedBy ?? undefined,
    decidedAt: r.decidedAt ?? undefined,
    decisionNote: r.decisionNote ?? undefined,
  }))
}

export function decideItemCancel(id: string, approve: boolean, reason: string) {
  const error = validateItemCancelDecision(reason)
  if (error) return Promise.reject(new Error(error))
  return authenticatedRequest<unknown>(`manager/approvals/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ approve, reason: reason.trim() }),
  })
}
