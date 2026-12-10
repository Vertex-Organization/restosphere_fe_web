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
let failure = null
globalThis.fetch = async (url, init = {}) => {
  const route = String(url).replace('http://api.test/', '')
  calls.push({ method: (init.method || 'GET').toUpperCase(), route, body: init.body })
  if (failure)
    return new Response(JSON.stringify(failure.body), {
      status: failure.status,
      headers: { 'Content-Type': 'application/json' },
    })
  return new Response(JSON.stringify(init.method ? rows[0] : rows), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

const incidents = await import(moduleUrl('src/api/manager/incidents.ts'))

const row = (over) => ({
  id: 'i1',
  code: 'I-001',
  type: 'OUT_OF_STOCK',
  severity: 'HIGH',
  status: 'OPEN',
  title: 'OUT_OF_STOCK',
  description: 'Hết cua',
  orderLabel: 'Bàn A1 · Lượt 2',
  itemName: 'Cua rang me',
  reporterId: 'e1',
  reporterName: 'Bếp A',
  assigneeId: null,
  assigneeName: null,
  at: '2026-12-10T10:00:00Z',
  response: null,
  ...over,
})

test('the list reads the manager incident endpoint and keeps what the screen needs', async () => {
  rows = [
    row({}),
    row({
      id: 'i2',
      status: 'RESOLVED',
      assigneeId: 'm1',
      assigneeName: 'Quản lý',
      response: { by: 'm1', at: '2026-12-10T11:00:00Z', text: 'Đã mua thêm' },
    }),
  ]
  calls.length = 0
  const list = await incidents.listIncidents()
  assert.equal(calls[0].route, 'manager/incidents')
  assert.equal(list.length, 2)
  assert.equal(list[0].reporterName, 'Bếp A')
  assert.equal(list[0].orderLabel, 'Bàn A1 · Lượt 2')
  assert.equal(list[1].response.text, 'Đã mua thêm')
})

test('the screen can be filtered by status and severity and newest comes first', () => {
  const list = [
    { ...row({}), at: '2026-12-10T08:00:00Z' },
    { ...row({ id: 'i2', severity: 'LOW' }), at: '2026-12-10T09:00:00Z' },
    { ...row({ id: 'i3', status: 'RESOLVED' }), at: '2026-12-10T07:00:00Z' },
  ]
  assert.deepEqual(
    incidents.filterIncidents(list, '', '').map((i) => i.id),
    ['i2', 'i1', 'i3'],
  )
  assert.deepEqual(
    incidents.filterIncidents(list, 'OPEN', '').map((i) => i.id),
    ['i2', 'i1'],
  )
  assert.deepEqual(
    incidents.filterIncidents(list, 'OPEN', 'LOW').map((i) => i.id),
    ['i2'],
  )
  assert.deepEqual(
    incidents.filterIncidents(list, 'RESOLVED', 'LOW').map((i) => i.id),
    [],
  )
})

test('resolved incidents can close and closed incidents offer no reopening', () => {
  assert.deepEqual(incidents.nextStatuses('OPEN'), ['ACKNOWLEDGED', 'RESOLVED'])
  assert.deepEqual(incidents.nextStatuses('ACKNOWLEDGED'), ['RESOLVED'])
  assert.deepEqual(incidents.nextStatuses('RESOLVED'), ['CLOSED'])
  assert.deepEqual(incidents.nextStatuses('CLOSED'), [])
})

test('resolving needs an assignee and a resolution of at least five characters', () => {
  assert.match(incidents.validateUpdate('RESOLVED', '', 'Đã xử lý xong'), /người xử lý/)
  assert.match(incidents.validateUpdate('RESOLVED', 'm1', ''), /cách xử lý/)
  assert.match(incidents.validateUpdate('RESOLVED', 'm1', 'abc'), /5/)
  assert.equal(incidents.validateUpdate('RESOLVED', 'm1', 'Đã mua thêm'), '')
  assert.equal(incidents.validateUpdate('ACKNOWLEDGED', '', ''), '')
  assert.match(incidents.validateUpdate('ACKNOWLEDGED', '', 'abc'), /5/)
  assert.match(incidents.validateUpdate('ACKNOWLEDGED', '', 'x'.repeat(2001)), /2000/)
})

test('an update sends the status, assignee and reply to the incident endpoint', async () => {
  rows = [row({ status: 'RESOLVED' })]
  calls.length = 0
  await incidents.updateIncident('i1', {
    status: 'RESOLVED',
    assigneeId: 'm1',
    reply: ' Đã mua thêm ',
  })
  assert.equal(calls[0].method, 'PATCH')
  assert.equal(calls[0].route, 'manager/incidents/i1')
  assert.deepEqual(JSON.parse(calls[0].body), {
    status: 'RESOLVED',
    assigneeId: 'm1',
    reply: 'Đã mua thêm',
  })
  calls.length = 0
  await incidents.updateIncident('i1', { status: 'ACKNOWLEDGED' })
  assert.deepEqual(JSON.parse(calls[0].body), { status: 'ACKNOWLEDGED' })
})

test('a refused update is rejected before it is sent', async () => {
  calls.length = 0
  await assert.rejects(
    incidents.updateIncident('i1', { status: 'RESOLVED', reply: 'ok' }),
    /người xử lý/,
  )
  assert.equal(calls.length, 0)
})

test('labels are Vietnamese for every status, severity and type', () => {
  assert.equal(incidents.INCIDENT_STATUS_LABEL.OPEN, 'Chưa xử lý')
  assert.equal(incidents.INCIDENT_STATUS_LABEL.ACKNOWLEDGED, 'Đã tiếp nhận')
  assert.equal(incidents.INCIDENT_STATUS_LABEL.RESOLVED, 'Đã xử lý')
  assert.equal(incidents.SEVERITY_LABEL.CRITICAL, 'Khẩn cấp')
  assert.equal(incidents.INCIDENT_TYPE_LABEL.EQUIPMENT, 'Thiết bị hỏng')
})
