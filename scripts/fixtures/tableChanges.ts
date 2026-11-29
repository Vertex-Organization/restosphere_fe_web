import type { TableChangeRequest } from '../../src/api/tableChanges'

export function createTableChanges(now: Date): TableChangeRequest[] {
  const base = {
    status: 'PENDING' as const,
    requestedBy: { id: 'NV002', name: 'Nguyễn Văn Hùng' },
    requestedAt: now.toISOString(),
    reason: 'Khách đề nghị đổi bàn.',
  }
  return [
    {
      ...base,
      id: 'TC-001',
      code: 'TC-001',
      type: 'MERGE',
      sessionId: 'S02',
      tableName: 'B02',
      sourceSessionId: 'S03',
      sourceTableName: 'B03',
    },
    {
      ...base,
      id: 'TC-002',
      code: 'TC-002',
      type: 'SPLIT',
      sessionId: 'S05',
      tableName: 'B05',
      targetTableId: 'B07',
      targetTableName: 'B07',
      guestCount: 3,
      items: [
        { itemId: 'I01', name: 'Cơm chiên', quantity: 2 },
        { itemId: 'I02', name: 'Trà đào', quantity: 3 },
      ],
    },
  ]
}
