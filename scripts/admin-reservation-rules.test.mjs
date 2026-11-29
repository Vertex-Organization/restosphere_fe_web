import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

const urls = new Map()
const dataUrl = (js) => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
function moduleUrl(file) {
  file = path.resolve(file)
  if (urls.has(file)) return urls.get(file)
  const js = ts
    .transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
    })
    .outputText.replace('import.meta.env.VITE_API_BASE_URL', 'undefined')
    .replace(
      /from ['"](.+?)['"]/g,
      (_, spec) => `from '${moduleUrl(path.resolve(path.dirname(file), `${spec}.ts`))}'`,
    )
  const url = dataUrl(js)
  urls.set(file, url)
  return url
}
urls.set(
  path.resolve('src/api/auth.ts'),
  dataUrl(
    `import { apiRequest } from '${moduleUrl('src/api/client.ts')}'\nexport const authenticatedRequest = (p, o) => apiRequest(p, o)`,
  ),
)

const rules = await import(moduleUrl('src/api/admin/reservationRules.ts'))
const { adminService } = await import(moduleUrl('src/api/admin/service.ts'))

const valid = {
  bookingWindowDays: '30',
  depositRatePercent: '50',
  groupGuestThreshold: '20',
  groupDepositAmount: '0',
}

test('rulesToForm uses defaults for missing or out-of-range values', () => {
  assert.deepEqual(rules.rulesToForm(null), {
    bookingWindowDays: '365',
    depositRatePercent: '50',
    groupGuestThreshold: '20',
    groupDepositAmount: '0',
  })
  assert.equal(rules.rulesToForm({ bookingWindowDays: 0 }).bookingWindowDays, '365')
  assert.equal(rules.rulesToForm({ groupDepositAmount: 500000 }).groupDepositAmount, '500000')
})

test('validateReservationRules enforces integer bounds per field', () => {
  assert.deepEqual(rules.validateReservationRules(valid).rules, {
    bookingWindowDays: 30,
    depositRatePercent: 50,
    groupGuestThreshold: 20,
    groupDepositAmount: 0,
  })
  const edges = {
    bookingWindowDays: [
      ['1', '365'],
      ['0', '366'],
    ],
    depositRatePercent: [['0', '100'], ['101']],
    groupGuestThreshold: [
      ['2', '200'],
      ['1', '201'],
    ],
    groupDepositAmount: [['0', '50000000'], ['50000001']],
  }
  for (const [field, [ok, bad]] of Object.entries(edges)) {
    for (const value of ok)
      assert.ok(rules.validateReservationRules({ ...valid, [field]: value }).rules, field + value)
    for (const value of [...bad, '', ' ', '-1', '1.5', '1e2', 'abc']) {
      const result = rules.validateReservationRules({ ...valid, [field]: value })
      assert.equal(result.rules, undefined, `${field}=${value}`)
      assert.deepEqual(Object.keys(result.errors), [field])
    }
  }
  assert.match(
    rules.validateReservationRules({ ...valid, groupDepositAmount: 'x' }).errors.groupDepositAmount,
    /0 đến 50\.000\.000/,
  )
})

test('groupDepositHint formats money and shows zero as disabled', () => {
  assert.equal(rules.groupDepositHint('0'), 'Tắt cọc đoàn')
  assert.equal(rules.groupDepositHint('1500000').replace(/\s/g, ' '), '1.500.000 ₫')
  assert.equal(rules.groupDepositHint(''), '—')
})

test('apiFieldErrors maps errors map and field/detail onto known fields', () => {
  const fields = rules.RULE_FIELDS
  assert.deepEqual(
    rules.apiFieldErrors({ errors: { depositRatePercent: 'Sai', other: 'x' } }, fields),
    { depositRatePercent: 'Sai' },
  )
  assert.deepEqual(
    rules.apiFieldErrors({ field: 'bookingWindowDays', detail: 'Quá lớn' }, fields),
    {
      bookingWindowDays: 'Quá lớn',
    },
  )
  assert.deepEqual(rules.apiFieldErrors({ field: 'unknown', detail: 'x' }, fields), {})
})

test('todayIn uses the restaurant timezone, not the machine clock', () => {
  const lateUtc = Date.parse('2026-11-29T18:30:00Z')
  assert.equal(rules.todayIn('Asia/Ho_Chi_Minh', lateUtc), '2026-11-30')
  assert.equal(rules.todayIn('UTC', lateUtc), '2026-11-29')
  assert.equal(rules.todayIn('', lateUtc), '2026-11-30')
})

test('validateClosedDay allows today and future, rejects past and empty', () => {
  assert.equal(rules.validateClosedDay('2026-11-30', '2026-11-30'), undefined)
  assert.equal(rules.validateClosedDay('2026-12-01', '2026-11-30'), undefined)
  assert.match(rules.validateClosedDay('2026-11-29', '2026-11-30'), /quá khứ/)
  assert.match(rules.validateClosedDay('', '2026-11-30'), /Chọn ngày/)
})

test('upcomingClosedDays drops past days and sorts ascending', () => {
  const list = [
    { id: 'c', day: '2026-12-24' },
    { id: 'a', day: '2026-11-01' },
    { id: 'b', day: '2026-11-30', reason: 'Bảo trì' },
  ]
  assert.deepEqual(
    rules.upcomingClosedDays(list, '2026-11-30').map((d) => d.id),
    ['b', 'c'],
  )
  assert.equal(list[0].id, 'c')
})

test('admin service calls reservation rules and closed days endpoints and keeps API errors', async () => {
  const previous = globalThis.fetch
  const calls = []
  let failure
  const data = {
    'admin/settings/reservation-rules': {
      bookingWindowDays: 365,
      depositRatePercent: 50,
      groupGuestThreshold: 20,
      groupDepositAmount: 0,
    },
    'admin/settings/closed-days': [{ id: 'cd-1', day: '2026-12-24', reason: null }],
  }
  globalThis.fetch = async (url, options = {}) => {
    const route = url.replace(/^\/api\/v1\//, '').replace(/\?.*$/, '')
    const method = options.method || 'GET'
    calls.push({ route, method, body: options.body })
    if (failure && method !== 'GET') return Response.json(failure.body, { status: failure.status })
    if (method === 'DELETE') return new Response(null, { status: 204 })
    if (method === 'POST') return Response.json({ id: 'cd-2', day: '2026-12-25' }, { status: 201 })
    if (method === 'PUT') return Response.json(JSON.parse(options.body))
    return Response.json(data[route] ?? (route.startsWith('admin/audit-logs') ? [] : {}))
  }
  try {
    const loaded = await adminService.load()
    assert.deepEqual(loaded.reservationRules, data['admin/settings/reservation-rules'])
    assert.deepEqual(loaded.closedDays, data['admin/settings/closed-days'])
    assert.ok(!calls.some((c) => c.route.includes('discount-limits')))

    calls.length = 0
    const next = { ...data['admin/settings/reservation-rules'], groupDepositAmount: 2000000 }
    await adminService.execute({ type: 'reservationRules.update', rules: next })
    assert.deepEqual(calls[0], {
      route: 'admin/settings/reservation-rules',
      method: 'PUT',
      body: JSON.stringify(next),
    })

    calls.length = 0
    await adminService.execute({
      type: 'closedDay.create',
      closedDay: { day: '2026-12-25', reason: 'Giáng sinh' },
    })
    assert.equal(calls[0].route, 'admin/settings/closed-days')
    assert.equal(calls[0].method, 'POST')
    assert.deepEqual(JSON.parse(calls[0].body), { day: '2026-12-25', reason: 'Giáng sinh' })

    calls.length = 0
    await adminService.execute({ type: 'closedDay.delete', id: 'cd 1' })
    assert.deepEqual(calls[0], {
      route: 'admin/settings/closed-days/cd%201',
      method: 'DELETE',
      body: undefined,
    })

    const detail =
      'Ngày 25/12/2026 còn 2 lịch đặt chưa xử lý, hãy dời hoặc hủy trước khi khai báo ngày nghỉ.'
    failure = { status: 409, body: { detail } }
    await assert.rejects(
      adminService.execute({ type: 'closedDay.create', closedDay: { day: '2026-12-25' } }),
      (error) => error.status === 409 && error.detail === detail,
    )

    failure = { status: 400, body: { errors: { depositRatePercent: 'Tối đa 100' } } }
    await assert.rejects(
      adminService.execute({ type: 'reservationRules.update', rules: next }),
      (error) =>
        error.status === 400 &&
        rules.apiFieldErrors(error, rules.RULE_FIELDS).depositRatePercent === 'Tối đa 100',
    )
  } finally {
    globalThis.fetch = previous
  }
})
