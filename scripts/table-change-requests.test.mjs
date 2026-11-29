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

const changes = await import(moduleUrl('src/api/tableChanges.ts'))
const { ApiError } = await import(moduleUrl('src/api/client.ts'))

const base = {
  id: 'r1',
  code: 'TC-001',
  status: 'PENDING',
  sessionId: 's1',
  reason: 'Khách muốn ngồi chung',
  requestedBy: { id: 'NV002', name: 'Phục vụ' },
  requestedAt: '2026-11-29T05:00:00Z',
}

async function withFetch(handler, run) {
  const previous = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), method: options?.method ?? 'GET', body: options?.body })
    return handler(url, options)
  }
  try {
    await run(calls)
  } finally {
    globalThis.fetch = previous
  }
}

test('validateDecision requires a reject reason and caps it at 500 chars', () => {
  assert.equal(changes.validateDecision(false, ''), 'Nhập lý do từ chối.')
  assert.equal(changes.validateDecision(false, '   '), 'Nhập lý do từ chối.')
  assert.match(changes.validateDecision(false, 'x'.repeat(501)), /500/)
  assert.equal(changes.validateDecision(false, 'x'.repeat(500)), '')
  assert.equal(changes.validateDecision(true), '')
  assert.equal(changes.validateDecision(true, ''), '')
})

test('describeTableChange renders merge and split lines', () => {
  assert.equal(
    changes.describeTableChange({
      ...base,
      type: 'MERGE',
      tableName: 'B02',
      sourceTableName: 'B03',
    }),
    'B03 → gộp vào B02',
  )
  assert.equal(
    changes.describeTableChange({
      ...base,
      type: 'MERGE',
      tableName: 'B03',
      targetTableName: 'B02',
    }),
    'B03 → gộp vào B02',
  )
  const split = {
    ...base,
    type: 'SPLIT',
    tableName: 'B05',
    targetTableName: 'B07',
    items: [
      { itemId: 'i1', name: 'Cơm', quantity: 4 },
      { itemId: 'i2', name: 'Trà', quantity: 1 },
    ],
  }
  assert.equal(
    changes.describeTableChange({ ...split, guestCount: 3 }),
    'Tách 2 món từ B05 sang B07, 3 khách',
  )
  assert.equal(changes.describeTableChange(split), 'Tách 2 món từ B05 sang B07')
  assert.deepEqual(changes.TABLE_CHANGE_TYPE_LABEL, { MERGE: 'Gộp bàn', SPLIT: 'Tách bàn' })
})

test('service calls the table-change endpoints with the contract bodies', async () => {
  await withFetch(
    (url) =>
      String(url).includes('/decision') ? new Response(null, { status: 204 }) : Response.json([]),
    async (calls) => {
      assert.deepEqual(await changes.list('PENDING'), [])
      assert.deepEqual(await changes.list(), [])
      await changes.decide('a/b', true)
      await changes.decide('r1', false, 'Bàn đích đã có khách')
      assert.deepEqual(
        calls.map((c) => [c.method, c.url.replace(/^.*\/api\/v1\//, '')]),
        [
          ['GET', 'table-change-requests?status=PENDING'],
          ['GET', 'table-change-requests'],
          ['POST', 'table-change-requests/a%2Fb/decision'],
          ['POST', 'table-change-requests/r1/decision'],
        ],
      )
      assert.deepEqual(JSON.parse(calls[2].body), { approve: true })
      assert.deepEqual(JSON.parse(calls[3].body), {
        approve: false,
        reason: 'Bàn đích đã có khách',
      })
      await assert.rejects(changes.decide('r1', false, ''), /Nhập lý do từ chối/)
      assert.equal(calls.length, 4)
    },
  )
})

test('a 409 rejects with the server detail', async () => {
  await withFetch(
    () => Response.json({ detail: 'Yêu cầu đã được xử lý.' }, { status: 409 }),
    async () => {
      await assert.rejects(changes.decide('r1', true), (error) => {
        assert.ok(error instanceof ApiError)
        assert.equal(error.status, 409)
        assert.equal(error.detail, 'Yêu cầu đã được xử lý.')
        return true
      })
    },
  )
})
