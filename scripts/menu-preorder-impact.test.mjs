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
let affected = 0
globalThis.fetch = async (url) => {
  calls.push(String(url).replace('http://api.test/', ''))
  return new Response(JSON.stringify({ reservations: affected }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

const { confirmPreorderImpact, preorderWarning } = await import(
  moduleUrl('src/api/manager/menuImpact.ts')
)

test('only a switch to sold out or discontinued asks the server', async () => {
  calls.length = 0
  for (const [from, to] of [
    ['AVAILABLE', 'AVAILABLE'],
    ['SOLD_OUT', 'SOLD_OUT'],
    ['SOLD_OUT', 'AVAILABLE'],
  ])
    assert.equal(await confirmPreorderImpact('m1', from, to, () => false), true)
  assert.equal(await confirmPreorderImpact('', undefined, 'SOLD_OUT', () => false), true)
  assert.deepEqual(calls, [])
})

test('no affected reservations means no question', async () => {
  affected = 0
  let asked = false
  const ok = await confirmPreorderImpact('m1', 'AVAILABLE', 'DISCONTINUED', () => (asked = true))
  assert.equal(ok, true)
  assert.equal(asked, false)
  assert.deepEqual(calls, ['menu/items/m1/preorder-impact'])
})

test('affected reservations are counted in the question and the answer decides', async () => {
  affected = 3
  let message = ''
  const ask = (answer) => (text) => ((message = text), answer)
  assert.equal(await confirmPreorderImpact('m1', 'AVAILABLE', 'SOLD_OUT', ask(false)), false)
  assert.equal(await confirmPreorderImpact('m1', 'AVAILABLE', 'SOLD_OUT', ask(true)), true)
  assert.equal(message, preorderWarning(3, 'SOLD_OUT'))
  assert.match(message, /3 đơn đặt trước/)
})
