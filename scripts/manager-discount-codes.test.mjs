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
    .outputText.replace('import.meta.env.VITE_API_BASE_URL', 'undefined')
    .replace(
      /from ['"](.+?)['"]/g,
      (_, spec) => `from '${moduleUrl(path.resolve(path.dirname(file), `${spec}.ts`))}'`,
    )
  const url = `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
  urls.set(file, url)
  return url
}

const { parseDiscountForm, formInitialOf, describeDiscountValue } = await import(
  moduleUrl('src/api/manager/discountForm.ts')
)
const { describeDiscountError } = await import(moduleUrl('src/api/manager/discountCodes.ts'))
const { addDays, businessDay } = await import(moduleUrl('src/api/manager/dates.ts'))
const { ApiError } = await import(moduleUrl('src/api/client.ts'))

const valid = {
  code: 'SUMMER10',
  mode: 'PERCENT',
  value: '10',
  minSubtotal: '200000',
  maxDiscount: '50000',
  startsAt: '2026-12-01',
  endsAt: '2026-12-31',
  usageLimit: '100',
  memberOnly: true,
  active: true,
}

test('a valid form becomes the request body with whole-number fields and ISO dates', () => {
  const input = parseDiscountForm(valid, 0)
  assert.equal(input.code, 'SUMMER10')
  assert.equal(input.value, 10)
  assert.equal(input.minSubtotal, 200000)
  assert.equal(input.maxDiscount, 50000)
  assert.equal(input.usageLimit, 100)
  assert.equal(input.startsAt, '2026-12-01T00:00:00+07:00')
  assert.equal(input.endsAt, '2026-12-31T23:59:00+07:00')
  assert.equal(input.memberOnly, true)
})

test('empty optional fields become null and the cap is dropped for amount discounts', () => {
  const input = parseDiscountForm(
    {
      ...valid,
      mode: 'AMOUNT',
      value: '50000',
      maxDiscount: '9',
      usageLimit: '',
    },
    0,
  )
  assert.equal(input.maxDiscount, null)
  assert.equal(input.usageLimit, null)
})

test('both dates are required', () => {
  assert.throws(
    () => parseDiscountForm({ ...valid, startsAt: '' }, 0),
    (e) => e.field === 'startsAt' && /ngày bắt đầu/.test(e.message),
  )
  assert.throws(
    () => parseDiscountForm({ ...valid, endsAt: '' }, 0),
    (e) => e.field === 'endsAt' && /ngày kết thúc/.test(e.message),
  )
})

test('a new code starts today and ends 30 days later', () => {
  const blank = formInitialOf(null)
  assert.equal(blank.startsAt, businessDay())
  assert.equal(blank.endsAt, addDays(businessDay(), 30))
})

test('the code must be 3 to 30 letters or digits', () => {
  for (const code of ['AB', 'A'.repeat(31), 'SUMMER 10', 'GIẢM10', 'SALE-10', ''])
    assert.throws(() => parseDiscountForm({ ...valid, code }, 0), /3–30 ký tự/)
  assert.equal(parseDiscountForm({ ...valid, code: 'ABC' }, 0).code, 'ABC')
  assert.equal(parseDiscountForm({ ...valid, code: 'A'.repeat(30) }, 0).code.length, 30)
})

test('percent discounts stay within 1 to 100 and amounts must be positive whole numbers', () => {
  for (const value of ['0', '101', '10.5', '', '-5'])
    assert.throws(
      () => parseDiscountForm({ ...valid, value }, 0),
      (e) => e.field === 'value',
    )
  assert.equal(parseDiscountForm({ ...valid, value: '100' }, 0).value, 100)
  assert.equal(parseDiscountForm({ ...valid, mode: 'AMOUNT', value: '150000' }, 0).value, 150000)
})

test('the end date cannot be before the start date and the limit cannot drop below usage', () => {
  assert.throws(
    () => parseDiscountForm({ ...valid, startsAt: '2026-12-10', endsAt: '2026-12-01' }, 0),
    (e) => e.field === 'endsAt',
  )
  assert.doesNotThrow(() =>
    parseDiscountForm({ ...valid, startsAt: '2026-12-10', endsAt: '2026-12-10' }, 0),
  )
  assert.throws(
    () => parseDiscountForm({ ...valid, usageLimit: '3' }, 5),
    (e) => e.field === 'usageLimit',
  )
})

test('codes show as 10% or 50.000đ and an empty form starts as an active percent code', () => {
  assert.equal(describeDiscountValue({ mode: 'PERCENT', value: 10 }), '10%')
  assert.equal(describeDiscountValue({ mode: 'AMOUNT', value: 50000 }), '50.000đ')
  const blank = formInitialOf(null)
  assert.equal(blank.mode, 'PERCENT')
  assert.equal(blank.active, true)
  assert.equal(blank.minSubtotal, '0')
})

test('backend errors keep their Vietnamese detail, field and the 409 fallback', () => {
  const detail = describeDiscountError(
    new ApiError(400, 'x', 'Mã giảm giá đã tồn tại.', 'code'),
    'fallback',
  )
  assert.equal(detail.message, 'Mã giảm giá đã tồn tại.')
  assert.equal(detail.field, 'code')
  const conflict = describeDiscountError(
    new ApiError(409, 'x'),
    'Mã đã được dùng nên không xóa được.',
  )
  assert.equal(conflict.message, 'Mã đã được dùng nên không xóa được.')
  const fields = describeDiscountError(
    new ApiError(400, 'x', undefined, undefined, { value: 'Mức giảm không hợp lệ.' }),
    'fallback',
  )
  assert.equal(fields.field, 'value')
  assert.equal(fields.message, 'Mức giảm không hợp lệ.')
})
