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
const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
globalThis.fetch = async (url, init = {}) => {
  const method = (init.method || 'GET').toUpperCase()
  const route = String(url).replace('http://api.test/', '')
  calls.push({ method, route, body: init.body ? JSON.parse(init.body) : undefined })
  if (method !== 'GET') return json(200, {})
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
  return json(200, [])
}

const { cashierService } = await import(moduleUrl('src/api/billing/service.ts'))
const { voidRequestBlock } = await import(moduleUrl('src/api/billing/selectors.ts'))

const cashier = { id: 'u1', role: 'CASHIER', permissions: ['requests.create'] }
const cash = {
  id: 'p1',
  method: 'CASH',
  status: 'SUCCEEDED',
  shiftId: 's1',
}
const data = (over = {}) => ({
  config: { shiftsEnabled: true },
  shifts: [{ id: 's1', status: 'OPEN' }],
  requests: [],
  ...over,
})

test('asking to void sends the reason to the payment void-requests endpoint', async () => {
  calls.length = 0
  await cashierService.execute(cashier, {
    type: 'request-void',
    paymentId: 'p1',
    reason: 'Thu nhầm số tiền',
  })
  const post = calls.find((c) => c.method === 'POST')
  assert.equal(post.route, 'cashier/payments/p1/void-requests')
  assert.deepEqual(post.body, { reason: 'Thu nhầm số tiền' })
})

test('a cash payment of an open shift can be sent to the manager', () => {
  assert.equal(voidRequestBlock(data(), cash, cashier), null)
})

test('only cash, only successful bill payments, only while the shift is open', () => {
  assert.match(voidRequestBlock(data(), { ...cash, method: 'PAYOS' }, cashier), /tiền mặt/)
  assert.match(voidRequestBlock(data(), { ...cash, status: 'VOIDED' }, cashier), /thành công/)
  assert.match(voidRequestBlock(data(), { ...cash, reservationId: 'r1' }, cashier), /thành công/)
  assert.match(
    voidRequestBlock(data({ shifts: [{ id: 's1', status: 'CLOSED' }] }), cash, cashier),
    /Ca của giao dịch đã đóng/,
  )
})

test('with cashier shifts turned off a cash payment can be voided without a shift', () => {
  const off = { config: { shiftsEnabled: false } }
  assert.equal(
    voidRequestBlock(data({ ...off, shifts: [] }), { ...cash, shiftId: undefined }, cashier),
    null,
  )
  assert.equal(
    voidRequestBlock(data({ ...off, shifts: [{ id: 's1', status: 'CLOSED' }] }), cash, cashier),
    null,
  )
  assert.match(voidRequestBlock(data(off), { ...cash, method: 'PAYOS' }, cashier), /tiền mặt/)
})

test('a pending request or a missing permission hides the form', () => {
  const pending = data({ requests: [{ paymentId: 'p1', status: 'PENDING' }] })
  assert.match(voidRequestBlock(pending, cash, cashier), /đang chờ quản lý/)
  const done = data({ requests: [{ paymentId: 'p1', status: 'REJECTED' }] })
  assert.equal(voidRequestBlock(done, cash, cashier), null)
  assert.match(voidRequestBlock(data(), cash, { ...cashier, permissions: [] }), /không có quyền/)
})
