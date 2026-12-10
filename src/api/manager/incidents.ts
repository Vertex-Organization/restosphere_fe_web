import { authenticatedRequest } from '../auth'

export type IncidentStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED' | 'CLOSED'
export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export interface Incident {
  id: string
  code: string
  type: string
  severity: IncidentSeverity
  status: IncidentStatus
  description: string
  orderLabel?: string
  itemName?: string
  reporterId: string
  reporterName: string
  assigneeId?: string
  assigneeName?: string
  at: string
  response?: { by?: string; at: string; text: string }
}

interface IncidentDto extends Omit<
  Incident,
  'orderLabel' | 'itemName' | 'assigneeId' | 'assigneeName' | 'response'
> {
  orderLabel?: string | null
  itemName?: string | null
  assigneeId?: string | null
  assigneeName?: string | null
  response?: { by?: string | null; at: string; text: string } | null
}

export const INCIDENT_STATUS_LABEL: Record<IncidentStatus, string> = {
  OPEN: 'Chưa xử lý',
  ACKNOWLEDGED: 'Đã tiếp nhận',
  RESOLVED: 'Đã xử lý',
  CLOSED: 'Đã đóng',
}

export const SEVERITY_LABEL: Record<IncidentSeverity, string> = {
  LOW: 'Thấp',
  MEDIUM: 'Trung bình',
  HIGH: 'Cao',
  CRITICAL: 'Khẩn cấp',
}

export const INCIDENT_TYPE_LABEL: Record<string, string> = {
  OUT_OF_STOCK: 'Hết nguyên liệu',
  EQUIPMENT: 'Thiết bị hỏng',
  CANNOT_PREPARE: 'Không thể chế biến',
  NOTE_CLARIFICATION: 'Cần xác nhận ghi chú',
  OTHER: 'Sự cố khác',
}

const MAX_REPLY = 2000
const MIN_REPLY = 5

const toIncident = (dto: IncidentDto): Incident => ({
  id: dto.id,
  code: dto.code,
  type: dto.type,
  severity: dto.severity,
  status: dto.status,
  description: dto.description,
  ...(dto.orderLabel ? { orderLabel: dto.orderLabel } : {}),
  ...(dto.itemName ? { itemName: dto.itemName } : {}),
  reporterId: dto.reporterId,
  reporterName: dto.reporterName,
  ...(dto.assigneeId ? { assigneeId: dto.assigneeId } : {}),
  ...(dto.assigneeName ? { assigneeName: dto.assigneeName } : {}),
  at: dto.at,
  ...(dto.response ? { response: { ...dto.response, by: dto.response.by ?? undefined } } : {}),
})

export async function listIncidents(signal?: AbortSignal): Promise<Incident[]> {
  const rows = await authenticatedRequest<IncidentDto[] | null>('manager/incidents', { signal })
  return (rows ?? []).map(toIncident)
}

/** Newest first; an empty filter keeps everything. */
export function filterIncidents(
  list: readonly Incident[],
  status: IncidentStatus | '',
  severity: IncidentSeverity | '',
) {
  return list
    .filter((i) => (!status || i.status === status) && (!severity || i.severity === severity))
    .sort((a, b) => b.at.localeCompare(a.at) || a.code.localeCompare(b.code))
}

export function nextStatuses(status: IncidentStatus): IncidentStatus[] {
  if (status === 'OPEN') return ['ACKNOWLEDGED', 'RESOLVED']
  if (status === 'ACKNOWLEDGED') return ['RESOLVED']
  if (status === 'RESOLVED') return ['CLOSED']
  return []
}

export function validateUpdate(status: IncidentStatus, assigneeId: string, reply: string) {
  const text = reply.trim()
  if (status === 'RESOLVED') {
    if (!assigneeId) return 'Chọn người xử lý trước khi đánh dấu đã xử lý.'
    if (!text) return 'Nhập cách xử lý.'
  }
  if (text && text.length < MIN_REPLY) return `Cách xử lý cần ít nhất ${MIN_REPLY} ký tự.`
  if (text.length > MAX_REPLY) return `Cách xử lý tối đa ${MAX_REPLY} ký tự.`
  return ''
}

export interface IncidentUpdate {
  status: IncidentStatus
  assigneeId?: string
  reply?: string
}

export function updateIncident(id: string, update: IncidentUpdate) {
  const error = validateUpdate(update.status, update.assigneeId ?? '', update.reply ?? '')
  if (error) return Promise.reject(new Error(error))
  const reply = update.reply?.trim()
  return authenticatedRequest<IncidentDto>(`manager/incidents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({
      status: update.status,
      ...(update.assigneeId ? { assigneeId: update.assigneeId } : {}),
      ...(reply ? { reply } : {}),
    }),
  }).then(toIncident)
}
