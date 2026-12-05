import type { CashierData, CashierRequest } from './types'

export const isTableChange = (request: Pick<CashierRequest, 'type'>) =>
  request.type === 'MERGE_TABLE' || request.type === 'SPLIT_TABLE'

interface PayloadItem {
  itemId?: unknown
  quantity?: unknown
}

function parsePayload(payload: string | undefined): Record<string, unknown> {
  if (!payload) return {}
  try {
    const value: unknown = JSON.parse(payload)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function tableCodeOfSession(data: CashierData, sessionId: unknown) {
  const session = data.sessions.find((s) => s.id === sessionId)
  return data.tables.find((t) => t.id === session?.tableId)?.code ?? '—'
}

export function describeTableChange(data: CashierData, request: CashierRequest) {
  const payload = parsePayload(request.payload)
  const from = tableCodeOfSession(data, request.targetId)
  if (request.type === 'MERGE_TABLE')
    return `Ghép ${from} với ${tableCodeOfSession(data, payload.otherSessionId)}`
  const target = data.tables.find((t) => t.id === payload.targetTableId)?.code ?? '—'
  const parts: string[] = []
  if (typeof payload.guestCount === 'number') parts.push(`${payload.guestCount} khách`)
  const items = Array.isArray(payload.items) ? (payload.items as PayloadItem[]) : []
  for (const line of items) {
    const item = data.items.find((i) => i.id === line.itemId)
    const quantity = typeof line.quantity === 'number' ? line.quantity : item?.quantity
    parts.push(`${quantity ?? '?'} × ${item?.name ?? 'Món đã bỏ'}`)
  }
  return `Tách ${from} sang ${target}${parts.length ? `: ${parts.join(', ')}` : ''}`
}
