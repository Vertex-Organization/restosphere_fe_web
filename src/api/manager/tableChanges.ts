import type { Approval, ManagerData } from './types'

export const isTableChange = (approval: Pick<Approval, 'type'>) =>
  approval.type === 'MERGE_TABLE' || approval.type === 'SPLIT_TABLE'

function parsePayload(payload: string | undefined): Record<string, unknown> {
  if (!payload) return {}
  try {
    const value: unknown = JSON.parse(payload)
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

function tableCodeOfSession(data: ManagerData, sessionId: unknown) {
  const session = data.sessions.find((s) => s.id === sessionId)
  return data.tables.find((t) => t.id === session?.tableId)?.code ?? '—'
}

export function describeTableChange(data: ManagerData, approval: Approval) {
  const payload = parsePayload(approval.payload)
  const from = tableCodeOfSession(data, approval.targetId)
  if (approval.type === 'MERGE_TABLE')
    return `Ghép ${from} với ${tableCodeOfSession(data, payload.otherSessionId)}`
  const target = data.tables.find((t) => t.id === payload.targetTableId)?.code ?? '—'
  const parts: string[] = []
  if (typeof payload.guestCount === 'number') parts.push(`${payload.guestCount} khách`)
  const items = Array.isArray(payload.items)
    ? (payload.items as { itemId?: unknown; quantity?: unknown }[])
    : []
  const lines = data.orders.flatMap((o) => o.items)
  for (const line of items) {
    const item = lines.find((i) => i.id === line.itemId)
    const quantity = typeof line.quantity === 'number' ? line.quantity : item?.quantity
    parts.push(`${quantity ?? '?'} × ${item?.name ?? 'Món đã bỏ'}`)
  }
  return `Tách ${from} sang ${target}${parts.length ? `: ${parts.join(', ')}` : ''}`
}
