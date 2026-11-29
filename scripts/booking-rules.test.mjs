import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import {
  BOOKING_COPY,
  addDays,
  dateIssue,
  depositAmount,
} from '../src/components/sites/sea-crown/catering/bookingCopy.ts'

const rules = { depositRatePercent: 50, groupGuestThreshold: 20, groupDepositAmount: 2_000_000 }

const urls = new Map()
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
  const url = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
  urls.set(file, url)
  return url
}

const { reservationService } = await import(moduleUrl('src/api/reservations/service.ts'))

test('settings reject missing or invalid booking rules before the form can use them', async () => {
  const previous = globalThis.fetch
  const valid = {
    ...rules,
    bookingWindowDays: 365,
    closedDays: ['2028-02-29'],
    onlineReservations: true,
    timezone: 'Asia/Ho_Chi_Minh',
    areas: [],
  }
  let response = valid
  globalThis.fetch = async () => Response.json(response)
  try {
    assert.deepEqual(await reservationService.settings(), valid)
    response = { ...valid, depositRatePercent: 0, groupDepositAmount: 0, closedDays: [] }
    assert.deepEqual(await reservationService.settings(), response)
    const invalid = [null]
    for (const field of [
      'bookingWindowDays',
      'depositRatePercent',
      'groupGuestThreshold',
      'groupDepositAmount',
      'closedDays',
    ]) {
      const missing = { ...valid }
      delete missing[field]
      invalid.push(missing)
    }
    for (const [field, values] of Object.entries({
      bookingWindowDays: [0, 366, 1.5, '30'],
      depositRatePercent: [-1, 101, null],
      groupGuestThreshold: [1, 201],
      groupDepositAmount: [-1, 50_000_001],
      closedDays: [null, '2026-12-24', [null], ['2026-02-30'], ['2026-13-01']],
    })) {
      for (const value of values) invalid.push({ ...valid, [field]: value })
    }
    for (response of invalid)
      await assert.rejects(reservationService.settings(), /Cấu hình đặt bàn không hợp lệ/)
  } finally {
    globalThis.fetch = previous
  }
})

test('deposit is the larger of the food share and the group deposit', () => {
  assert.equal(depositAmount(6_000_000, 25, rules), 3_000_000)
  assert.equal(depositAmount(0, 25, rules), 2_000_000)
  assert.equal(depositAmount(1_000_000, 8, rules), 500_000)
  assert.equal(depositAmount(0, 8, rules), 0)
  assert.equal(depositAmount(0, 20, rules), 2_000_000)
  assert.equal(depositAmount(0, 19, rules), 0)
  assert.equal(depositAmount(0, 25, { ...rules, groupDepositAmount: 0 }), 0)
  assert.equal(depositAmount(1_000_000, 25, { ...rules, depositRatePercent: 0 }), 2_000_000)
  assert.equal(depositAmount(333, 1, rules), 167)
})

test('booking window counts calendar days across month and year ends', () => {
  assert.equal(addDays('2026-11-29', 365), '2027-11-29')
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
})

test('dates outside the window or on a closed day are rejected', () => {
  const closed = ['2026-12-24']
  assert.equal(dateIssue('2026-11-29', '2026-11-29', '2026-12-29', closed), null)
  assert.equal(dateIssue('2026-12-29', '2026-11-29', '2026-12-29', closed), null)
  assert.equal(dateIssue('2026-12-30', '2026-11-29', '2026-12-29', closed), 'range')
  assert.equal(dateIssue('2026-11-28', '2026-11-29', '2026-12-29', closed), 'range')
  assert.equal(dateIssue('', '2026-11-29', '2026-12-29', closed), 'range')
  assert.equal(dateIssue('2026-12-24', '2026-11-29', '2026-12-29', closed), 'closed')
  assert.equal(
    BOOKING_COPY.vi.closedDay('2026-12-24'),
    'Nhà hàng nghỉ ngày 24/12/2026, vui lòng chọn ngày khác.',
  )
})

test('deposit wording follows the configured rules in both languages', () => {
  const vi = BOOKING_COPY.vi
  assert.equal(
    vi.depositPolicy(rules),
    `Tôi đã đọc và đồng ý: tiền cọc (50% tạm tính món đặt trước; đoàn từ 20 khách cọc tối thiểu ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(2_000_000)}) không được hoàn lại dù hủy hoặc không đến.`,
  )
  assert.equal(
    vi.depositPolicy({ ...rules, groupDepositAmount: 0 }),
    'Tôi đã đọc và đồng ý: tiền cọc (50% tạm tính món đặt trước) không được hoàn lại dù hủy hoặc không đến.',
  )
  const groupOnly = vi.depositPolicy({ ...rules, depositRatePercent: 0 })
  assert.doesNotMatch(groupOnly, /%/)
  assert.match(groupOnly, /đoàn từ 20 khách/)
  const none = { ...rules, depositRatePercent: 0, groupDepositAmount: 0 }
  for (const t of [BOOKING_COPY.vi, BOOKING_COPY.en]) {
    assert.equal(t.depositPolicy(none), '')
    assert.equal(t.depositNotice(0, none), '')
    assert.doesNotMatch(t.depositNotice(3_000_000, { ...rules, depositRatePercent: 30 }), /50%/)
  }
  assert.equal(vi.bookingWindow(30), 'Nhận đặt bàn trong vòng 30 ngày tới.')
  assert.match(vi.bookingNote(15), /^Tiệc từ 15 khách/)
  assert.match(BOOKING_COPY.en.bookingNote(15), /^Parties of 15\+ guests/)
})
