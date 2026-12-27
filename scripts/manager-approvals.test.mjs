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
  getItem: (k) => store[k] ?? null,
  setItem: (k, v) => {
    store[k] = v
  },
  removeItem: (k) => {
    delete store[k]
  },
}
const calls = []
let rows = []
globalThis.fetch = async (url, init = {}) => {
  const route = String(url).replace('http://api.test/', '')
  calls.push({ method: (init.method || 'GET').toUpperCase(), route, body: init.body })
  return new Response(JSON.stringify(route.startsWith('manager/approvals') && !init.method ? rows : {}), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

const approvals = await import(moduleUrl('src/api/manager/approvals.ts'))

const row = (over) => ({
  id: 'a1',
  code: 'R1',
  type: 'MENU_STATUS',
  status: 'PENDING',
  targetLabel: 'Cua rang me',
  reason: 'Hết nguyên liệu',
  amount: null,
  menuStatus: 'SOLD_OUT',
  requestedBy: 'e1',
  requestedAt: '2026-12-10T10:00:00Z',
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
  ...over,
})

test('the list asks for every request, not only item cancellations', async () => {
  rows = [row({})]
  calls.length = 0
  await approvals.listApprovals()
  assert.equal(calls[0].route, 'manager/approvals')
})

test('only the kinds the restaurant works with are shown, with Vietnamese labels', async () => {
  rows = [
    row({ id: '1', type: 'MENU_STATUS' }),
    row({ id: '2', type: 'DISCOUNT', amount: 50000 }),
    row({ id: '3', type: 'PAYMENT_VOID', amount: 120000 }),
    row({ id: '4', type: 'CANCEL_ITEM' }),
    row({ id: '5', type: 'RESERVATION' }),
    row({ id: '6', type: 'BILL_ADJUSTMENT' }),
    row({ id: '7', type: 'MERGE_TABLE' }),
    row({ id: '8', type: 'SPLIT_TABLE' }),
  ]
  const list = await approvals.listApprovals()
  assert.deepEqual(
    list.map((r) => r.id),
    ['1', '2', '3', '4', '5'],
  )
  assert.equal(approvals.APPROVAL_TYPE_LABEL.MENU_STATUS, 'Đổi trạng thái món')
  assert.equal(approvals.APPROVAL_TYPE_LABEL.DISCOUNT, 'Giảm giá')
  assert.equal(approvals.APPROVAL_TYPE_LABEL.PAYMENT_VOID, 'Hủy giao dịch')
  assert.equal(approvals.APPROVAL_TYPE_LABEL.RESERVATION, 'Hủy đặt bàn')
  assert.equal(approvals.APPROVAL_TYPE_LABEL.CANCEL_ITEM, 'Hủy món')
})

test('a request carries its amount, requester, reason and the menu status it asks for', async () => {
  rows = [row({ type: 'MENU_STATUS', menuStatus: 'SOLD_OUT' }), row({ id: '2', type: 'DISCOUNT', amount: 50000, menuStatus: null })]
  const [menu, discount] = await approvals.listApprovals()
  assert.equal(menu.menuStatus, 'SOLD_OUT')
  assert.equal(menu.reason, 'Hết nguyên liệu')
  assert.equal(menu.requestedBy, 'e1')
  assert.equal(discount.amount, 50000)
  assert.equal(discount.menuStatus, undefined)
})

test('approving or rejecting needs a reason of five to a thousand characters', async () => {
  assert.match(approvals.validateApprovalDecision('abc'), /5/)
  assert.match(approvals.validateApprovalDecision('x'.repeat(1001)), /1000/)
  assert.equal(approvals.validateApprovalDecision('Đồng ý'), '')
  await assert.rejects(approvals.decideApproval('a1', true, 'ok'), /5/)
  calls.length = 0
  await approvals.decideApproval('a1', false, 'Không đủ lý do')
  assert.equal(calls[0].route, 'manager/approvals/a1/decision')
  assert.deepEqual(JSON.parse(calls[0].body), { approve: false, reason: 'Không đủ lý do' })
})

test('the action word follows the kind of request', () => {
  assert.equal(approvals.approveLabel('MENU_STATUS'), 'Duyệt đổi trạng thái')
  assert.equal(approvals.approveLabel('DISCOUNT'), 'Duyệt giảm giá')
  assert.equal(approvals.approveLabel('PAYMENT_VOID'), 'Duyệt hủy giao dịch')
  assert.equal(approvals.approveLabel('RESERVATION'), 'Duyệt hủy đặt bàn')
  assert.equal(approvals.approveLabel('CANCEL_ITEM'), 'Duyệt hủy món')
})
