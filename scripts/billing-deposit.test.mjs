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

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const billDto = (extra) => ({
  id: 'b1',
  code: 'HD1',
  sessionId: 's1',
  status: 'PAYMENT_REQUESTED',
  version: 2,
  createdAt: '2026-11-12T10:00:00+07:00',
  totals: { subtotal: 500000, discount: 0, serviceCharge: 0, tax: 0, total: 500000 },
  ...extra,
})
let bill = billDto({ deposit: 500000, outstanding: 0 })
const calls = []
globalThis.fetch = async (url, init = {}) => {
  const route = String(url).replace('http://api.test/', '')
  calls.push({
    method: (init.method || 'GET').toUpperCase(),
    route,
    body: init.body ? JSON.parse(init.body) : undefined,
  })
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
  if (route === 'cashier/bills') return json(200, [bill])
  return json(200, [])
}

const { cashierService } = await import(moduleUrl('src/api/billing/service.ts'))
const { billView, posRows } = await import(moduleUrl('src/api/billing/selectors.ts'))
const { createSeedData } = await import(moduleUrl('scripts/fixtures/billing.ts'))

const now = new Date('2026-11-12T12:00:00+07:00')

test('deposit and outstanding come through from the bill response', async () => {
  const { data } = await cashierService.execute({ id: 'u1' }, { type: 'read-notifications' })
  assert.equal(data.bills[0].deposit, 500000)
  assert.equal(data.bills[0].outstanding, 0)
  bill = billDto({})
  const plain = (await cashierService.execute({ id: 'u1' }, { type: 'read-notifications' })).data
  assert.equal(plain.bills[0].deposit, undefined)
  assert.equal(plain.bills[0].outstanding, undefined)
})

test('the amount to collect follows outstanding and falls back to total minus paid', () => {
  const d = createSeedData(now)
  const target = d.bills.find((b) => b.status === 'PAYMENT_REQUESTED')
  const before = billView(d, target.id)
  assert.equal(before.remaining, Math.max(0, target.totals.total - before.paid))
  target.deposit = 100000
  target.outstanding = Math.max(0, before.remaining - 100000)
  assert.equal(billView(d, target.id).remaining, target.outstanding)
  target.outstanding = 0
  assert.equal(billView(d, target.id).remaining, 0)
})

test('the counter list flags bills that carry a deposit', () => {
  const d = createSeedData(now)
  const target = d.bills.find((b) => b.status === 'PAYMENT_REQUESTED')
  assert.equal(posRows(d, now.getTime()).find((r) => r.billId === target.id).hasDeposit, false)
  target.deposit = 200000
  assert.equal(posRows(d, now.getTime()).find((r) => r.billId === target.id).hasDeposit, true)
})

test('counter payments exclude the deposit that is already inside the paid total', () => {
  const d = createSeedData(now)
  const target = d.bills.find(
    (b) =>
      b.status === 'PAYMENT_REQUESTED' &&
      !d.payments.some((p) => p.billId === b.id && p.status === 'SUCCEEDED'),
  )
  const payment = (id, amount) => ({
    id,
    code: id,
    billId: target.id,
    shiftId: 'x',
    method: 'CASH',
    status: 'SUCCEEDED',
    amount,
    createdBy: 'NV020',
    createdAt: now.toISOString(),
  })
  d.payments.push(payment('dep1', 500000))
  target.deposit = 500000
  let view = billView(d, target.id)
  assert.equal(view.paid, 500000)
  assert.equal(view.counterPaid, 0)
  d.payments.push(payment('cash1', 100000))
  view = billView(d, target.id)
  assert.equal(view.paid, 600000)
  assert.equal(view.counterPaid, 100000)
  delete target.deposit
  assert.equal(billView(d, target.id).counterPaid, 600000)
})

test('a surplus deposit comes through as money to refund and is absent otherwise', async () => {
  bill = billDto({ deposit: 650000, outstanding: 0, depositRefund: 150000 })
  const surplus = (await cashierService.execute({ id: 'u1' }, { type: 'read-notifications' })).data
  assert.equal(surplus.bills[0].depositRefund, 150000)
  bill = billDto({ deposit: 500000, outstanding: 0, depositRefund: 0 })
  const exact = (await cashierService.execute({ id: 'u1' }, { type: 'read-notifications' })).data
  assert.equal(exact.bills[0].depositRefund, undefined)
})

test('the refund line text names the surplus in dong', async () => {
  const { depositRefundText } = await import(moduleUrl('src/api/billing/selectors.ts'))
  assert.equal(depositRefundText(0), '')
  assert.equal(depositRefundText(undefined), '')
  assert.match(depositRefundText(150000), /^Cọc dư cần hoàn: 150\.000/)
})

test('closing a bill sends the way the surplus deposit was settled', async () => {
  calls.length = 0
  await cashierService.execute(
    { id: 'u1' },
    { type: 'close-zero', billId: 'b1', billVersion: 4, surplus: 'REFUND_CASH' },
  )
  assert.deepEqual(calls.find((c) => c.route.endsWith('close-zero')).body, {
    billVersion: 4,
    surplus: 'REFUND_CASH',
  })
  calls.length = 0
  await cashierService.execute({ id: 'u1' }, { type: 'close-zero', billId: 'b1', billVersion: 4 })
  assert.deepEqual(calls.find((c) => c.route.endsWith('close-zero')).body, { billVersion: 4 })
})

test('a surplus has to be settled before the bill can close', async () => {
  const { surplusChoiceError } = await import(moduleUrl('src/api/billing/selectors.ts'))
  assert.equal(surplusChoiceError(0, undefined), '')
  assert.equal(surplusChoiceError(undefined, undefined), '')
  assert.match(surplusChoiceError(50000, undefined), /cọc dư 50\.000/)
  assert.equal(surplusChoiceError(50000, 'REFUND_CASH'), '')
  assert.equal(surplusChoiceError(50000, 'VOLUNTARY'), '')
})
