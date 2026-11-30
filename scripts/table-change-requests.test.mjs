import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const urls = new Map()
function moduleUrl(file) {
  file = path.resolve(file)
  if (urls.has(file)) return urls.get(file)
  const js = ts
    .transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
    })
    .outputText.replace('import.meta.env.VITE_API_BASE_URL', "'http://api.test'")
    .replace(
      /from ['"](.+?)['"]/g,
      (_, spec) => `from '${moduleUrl(path.resolve(path.dirname(file), `${spec}.ts`))}'`,
    )
  const url = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
  urls.set(file, url)
  return url
}

const store = {
  'sea-crown.auth': JSON.stringify({
    accessToken: 'token',
    refreshToken: 'refresh',
    expiresAt: Date.now() + 3600000,
  }),
}
globalThis.sessionStorage = {
  getItem: (key) => store[key] ?? null,
  setItem: (key, value) => {
    store[key] = value
  },
  removeItem: (key) => {
    delete store[key]
  },
}

const calls = []
let reject = null
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const requests = [
  {
    id: 'r1',
    code: 'R001',
    type: 'MERGE_TABLE',
    status: 'PENDING',
    targetType: 'TABLE_SESSION',
    targetId: 's1',
    payload: JSON.stringify({ otherSessionId: 's2' }),
    reason: 'Ghép bàn',
    requestedBy: 'w1',
    requestedAt: '2026-11-12T10:00:00+07:00',
  },
  {
    id: 'r2',
    code: 'R002',
    type: 'SPLIT_TABLE',
    status: 'PENDING',
    billId: 'b1',
    targetType: 'TABLE_SESSION',
    targetId: 's1',
    payload: JSON.stringify({
      targetTableId: 't3',
      guestCount: 2,
      items: [{ itemId: 'i1', quantity: 2 }, { itemId: 'i2' }],
    }),
    reason: 'Tách bàn',
    requestedBy: 'w1',
    requestedAt: '2026-11-12T10:01:00+07:00',
  },
]
globalThis.fetch = async (url, init = {}) => {
  const method = (init.method || 'GET').toUpperCase()
  const route = String(url).replace('http://api.test/', '')
  calls.push({ method, route, body: init.body ? JSON.parse(init.body) : undefined })
  if (method !== 'GET') return reject ? json(reject.status, reject.body) : json(200, {})
  if (route === 'workspaces/cashier')
    return json(200, { config: { restaurantName: 'R', methods: {} }, staff: [] })
  if (route === 'cashier/config') return json(200, { restaurantName: 'R' })
  if (route === 'cashier/me')
    return json(200, {
      id: 'u1',
      name: 'N',
      username: 'n',
      role: 'CASHIER',
      discountLimitPercent: 0,
    })
  if (route === 'cashier/requests') return json(200, requests)
  return json(200, [])
}

const { cashierService } = await import(moduleUrl('src/api/billing/service.ts'))
const { describeTableChange, isTableChange } = await import(
  moduleUrl('src/api/billing/tableChanges.ts')
)
const { applyCashierCommand } = await import(moduleUrl('src/api/billing/rules.ts'))
const { createSeedData } = await import(moduleUrl('scripts/fixtures/billing.ts'))
const manager = await import(moduleUrl('src/api/manager/tableChanges.ts'))

const actor = { id: 'u1' }
const cashierData = {
  sessions: [
    { id: 's1', tableId: 't1' },
    { id: 's2', tableId: 't2' },
  ],
  tables: [
    { id: 't1', code: 'A01' },
    { id: 't2', code: 'A02' },
    { id: 't3', code: 'A05' },
  ],
  items: [
    { id: 'i1', name: 'Nước suối', quantity: 3 },
    { id: 'i2', name: 'Trà đào', quantity: 1 },
  ],
}

test('table change requests are loaded even without a bill id', async () => {
  const { data } = await cashierService.execute(actor, {
    type: 'read-notifications',
  })
  assert.deepEqual(
    data.requests.map((r) => [r.type, r.billId, r.targetType]),
    [
      ['MERGE_TABLE', '', 'TABLE_SESSION'],
      ['SPLIT_TABLE', 'b1', 'TABLE_SESSION'],
    ],
  )
  assert.ok(data.requests.every(isTableChange))
})

test('merge and split requests read as plain Vietnamese sentences', async () => {
  const { data } = await cashierService.execute(actor, { type: 'read-notifications' })
  const [merge, split] = data.requests
  assert.equal(describeTableChange(cashierData, merge), 'Ghép A01 với A02')
  assert.equal(
    describeTableChange(cashierData, split),
    'Tách A01 sang A05: 2 khách, 2 × Nước suối, 1 × Trà đào',
  )
})

test('approving posts the decision without a reason, rejecting sends the reason', async () => {
  calls.length = 0
  await cashierService.execute(actor, {
    type: 'decide-table-change',
    requestId: 'r1',
    approve: true,
    reason: '',
  })
  const approve = calls.find((c) => c.method === 'POST')
  assert.equal(approve.route, 'cashier/requests/r1/decision')
  assert.deepEqual(approve.body, { approve: true })
  calls.length = 0
  await cashierService.execute(actor, {
    type: 'decide-table-change',
    requestId: 'r1',
    approve: false,
    reason: 'Khách đổi ý',
  })
  assert.deepEqual(calls.find((c) => c.method === 'POST').body, {
    approve: false,
    reason: 'Khách đổi ý',
  })
})

test('a 409 on approval keeps the backend reason', async () => {
  reject = { status: 409, body: { detail: 'Bàn đã được thanh toán, không ghép được.' } }
  try {
    await assert.rejects(
      cashierService.execute(actor, {
        type: 'decide-table-change',
        requestId: 'r1',
        approve: true,
        reason: '',
      }),
      (e) => e.code === 'CONFLICT' && e.message === 'Bàn đã được thanh toán, không ghép được.',
    )
  } finally {
    reject = null
  }
})

test('local rules leave table change decisions to the server', () => {
  const now = new Date('2026-11-12T12:00:00+07:00')
  assert.throws(
    () =>
      applyCashierCommand(
        createSeedData(now),
        'NV020',
        { type: 'decide-table-change', requestId: 'x', approve: true, reason: '' },
        now,
      ),
    /qua máy chủ/,
  )
})

test('the manager sees the same sentences', () => {
  const data = {
    sessions: cashierData.sessions,
    tables: cashierData.tables,
    orders: [{ items: cashierData.items }],
  }
  assert.equal(
    manager.describeTableChange(data, {
      type: 'MERGE_TABLE',
      targetId: 's1',
      payload: JSON.stringify({ otherSessionId: 's2' }),
    }),
    'Ghép A01 với A02',
  )
  assert.equal(
    manager.describeTableChange(data, {
      type: 'SPLIT_TABLE',
      targetId: 's1',
      payload: JSON.stringify({
        targetTableId: 't3',
        guestCount: 2,
        items: [{ itemId: 'i1', quantity: 2 }, { itemId: 'i2' }],
      }),
    }),
    'Tách A01 sang A05: 2 khách, 2 × Nước suối, 1 × Trà đào',
  )
  assert.equal(manager.isTableChange({ type: 'DISCOUNT' }), false)
  assert.equal(
    manager.describeTableChange(data, { type: 'MERGE_TABLE', targetId: 's1' }),
    'Ghép A01 với —',
  )
})
