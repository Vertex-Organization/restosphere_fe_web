import { authenticatedRequest } from './auth'

export type TableChangeStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'
export interface TableChangeRequest {
  id: string
  code: string
  type: 'MERGE' | 'SPLIT'
  status: TableChangeStatus
  sessionId: string
  tableName: string
  sourceSessionId?: string
  sourceTableName?: string
  targetTableId?: string
  targetTableName?: string
  items?: { itemId: string; name: string; quantity: number }[]
  guestCount?: number
  reason: string
  requestedBy: { id: string; name: string }
  requestedAt: string
  decidedBy?: { id: string; name: string } | string
  decidedAt?: string
  decisionNote?: string
}

export const TABLE_CHANGE_TYPE_LABEL = { MERGE: 'Gộp bàn', SPLIT: 'Tách bàn' }

export function validateDecision(approve: boolean, reason = '') {
  if (!approve && !reason.trim()) return 'Nhập lý do từ chối.'
  if (reason.length > 500) return 'Lý do tối đa 500 ký tự.'
  return ''
}

export function describeTableChange(request: TableChangeRequest) {
  if (request.type === 'MERGE') {
    const source = request.sourceTableName || request.tableName
    const target = request.targetTableName || (request.sourceTableName ? request.tableName : '')
    return `${source} → gộp vào ${target || 'chưa có tên bàn đích'}`
  }
  const guests = request.guestCount == null ? '' : `, ${request.guestCount} khách`
  return `Tách ${request.items?.length ?? 0} món từ ${request.tableName} sang ${request.targetTableName || 'chưa có tên bàn đích'}${guests}`
}

export function list(status?: TableChangeStatus) {
  return authenticatedRequest<TableChangeRequest[]>(
    `table-change-requests${status ? `?status=${encodeURIComponent(status)}` : ''}`,
  )
}

export function decide(id: string, approve: boolean, reason?: string) {
  const error = validateDecision(approve, reason)
  if (error) return Promise.reject(new Error(error))
  return authenticatedRequest<void>(`table-change-requests/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify({ approve, ...(reason === undefined ? {} : { reason }) }),
  })
}
