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
  if (route === 'cashier/bills')
    return json(200, [
      {
        id: 'b1',
        code: 'HD1',
        sessionId: 's1',
        status: 'PAYMENT_REQUESTED',
        version: 4,
        createdAt: '2026-11-12T10:00:00+07:00',
        discount: { mode: 'PERCENT', value: 10, code: 'GIAM10', reason: 'Mã GIAM10' },
        totals: { subtotal: 450000, discount: 45000, serviceCharge: 0, tax: 0, total: 405000 },
      },
    ])
  return json(200, [])
}

const { cashierService } = await import(moduleUrl('src/api/billing/service.ts'))
const { needsMemberPhone } = await import(moduleUrl('src/api/billing/selectors.ts'))
const { applyCashierCommand } = await import(moduleUrl('src/api/billing/rules.ts'))
const { createSeedData } = await import(moduleUrl('scripts/fixtures/billing.ts'))

const actor = { id: 'u1' }

test('applying a code posts code, phone and bill version and reads discount.code back', async () => {
  calls.length = 0
  const result = await cashierService.execute(actor, {
    type: 'apply-discount-code',
    billId: 'b1',
    billVersion: 3,
    code: 'GIAM10',
    phone: '0901234567',
  })
  const post = calls.find((c) => c.method === 'POST')
  assert.equal(post.route, 'cashier/bills/b1/discount-code')
  assert.deepEqual(post.body, { code: 'GIAM10', phone: '0901234567', billVersion: 3 })
  assert.equal(result.data.bills[0].discount.code, 'GIAM10')
  assert.equal(result.data.bills[0].totals.discount, 45000)
})

test('the phone is left out of the request when not asked for', async () => {
  calls.length = 0
  await cashierService.execute(actor, {
    type: 'apply-discount-code',
    billId: 'b1',
    billVersion: 3,
    code: 'GIAM10',
  })
  assert.deepEqual(calls.find((c) => c.method === 'POST').body, {
    code: 'GIAM10',
    billVersion: 3,
  })
})

test('backend rejections keep their Vietnamese message and field', async () => {
  reject = {
    status: 400,
    body: { detail: 'Mã này chỉ dành cho thành viên, nhập số điện thoại.', field: 'phone' },
  }
  try {
    await assert.rejects(
      cashierService.execute(actor, {
        type: 'apply-discount-code',
        billId: 'b1',
        billVersion: 3,
        code: 'VIP',
      }),
      (error) =>
        error.code === 'INVALID' &&
        error.field === 'phone' &&
        needsMemberPhone(error.message) &&
        /thành viên/.test(error.message),
    )
    reject = { status: 409, body: { detail: 'Mã giảm giá đã hết hạn.' } }
    await assert.rejects(
      cashierService.execute(actor, {
        type: 'apply-discount-code',
        billId: 'b1',
        billVersion: 3,
        code: 'OLD',
      }),
      (error) => error.code === 'CONFLICT' && error.message === 'Mã giảm giá đã hết hạn.',
    )
  } finally {
    reject = null
  }
})

test('removing a code uses the existing discount delete endpoint', async () => {
  calls.length = 0
  await cashierService.execute(actor, { type: 'remove-discount', billId: 'b1', billVersion: 4 })
  const del = calls.find((c) => c.method === 'DELETE')
  assert.equal(del.route, 'cashier/bills/b1/discount?billVersion=4')
})

test('only the server applies codes, the local rules refuse', () => {
  const d = createSeedData(new Date('2026-11-12T12:00:00+07:00'))
  const bill = d.bills.find((b) => b.status === 'PAYMENT_REQUESTED')
  assert.throws(
    () =>
      applyCashierCommand(
        d,
        'NV020',
        { type: 'apply-discount-code', billId: bill.id, billVersion: bill.version, code: 'X' },
        new Date('2026-11-12T12:00:00+07:00'),
      ),
    /qua máy chủ/,
  )
})

test('member phone prompts are recognised from the backend message', () => {
  assert.equal(needsMemberPhone('Cần số điện thoại thành viên để dùng mã này.'), true)
  assert.equal(needsMemberPhone('Cần SĐT thành viên.'), true)
  assert.equal(needsMemberPhone('Mã giảm giá đã hết hạn.'), false)
})

test('asking for a discount posts the mode, value and reason to the request endpoint', async () => {
  calls.length = 0
  const result = await cashierService.execute(actor, {
    type: 'request-discount',
    billId: 'b1',
    billVersion: 4,
    mode: 'PERCENT',
    value: 15,
    reason: 'Khách thân thiết',
  })
  const post = calls.find((c) => c.method === 'POST')
  assert.equal(post.route, 'cashier/bills/b1/discount-requests')
  assert.deepEqual(post.body, {
    billVersion: 4,
    discount: { mode: 'PERCENT', value: 15, reason: 'Khách thân thiết' },
  })
  assert.match(result.summary, /quản lý/)
})

test('the local rules leave discount requests to the server', () => {
  const d = createSeedData(new Date('2026-11-12T12:00:00+07:00'))
  const bill = d.bills.find((b) => b.status === 'PAYMENT_REQUESTED')
  assert.throws(
    () =>
      applyCashierCommand(
        d,
        'NV020',
        {
          type: 'request-discount',
          billId: bill.id,
          billVersion: bill.version,
          mode: 'PERCENT',
          value: 5,
          reason: 'x',
        },
        new Date('2026-11-12T12:00:00+07:00'),
      ),
    /qua máy chủ/,
  )
})

test('the cashier staff fixture no longer holds the apply-discount permission', () => {
  const d = createSeedData(new Date('2026-11-12T12:00:00+07:00'))
  for (const member of d.staff.filter((s) => s.role === 'CASHIER')) {
    assert.ok(!member.permissions.includes('discounts.apply'), member.name)
    assert.equal(member.discountLimitPercent, 0)
  }
})
