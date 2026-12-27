import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

const dataUrl = (js) => `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
const compile = (path) =>
  ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText
const react = dataUrl(
  'export const useSyncExternalStore=(subscribe,get)=>{subscribe(()=>{});return get()}',
)
const { createRemoteStore } = await import(
  dataUrl(compile('../src/api/storefront/store.ts').replace("'react'", `'${react}'`))
)

test('the store keeps nothing in the browser and loads from the server once on first use', async () => {
  const source = readFileSync(new URL('../src/api/storefront/store.ts', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /localStorage|sessionStorage/)
  let loads = 0
  const store = createRemoteStore([], async () => [++loads])
  assert.deepEqual(store.get(), [])
  store.use()
  store.use()
  await new Promise((resolve) => setTimeout(resolve))
  assert.equal(loads, 1)
  assert.deepEqual(store.get(), [1])
})

test('refresh replaces what is shown with what the server now holds', async () => {
  let rows = ['a']
  const store = createRemoteStore([], async () => rows)
  await store.refresh()
  assert.deepEqual(store.get(), ['a'])
  rows = ['a', 'b']
  await store.refresh()
  assert.deepEqual(store.get(), ['a', 'b'])
})

test('a failed load keeps the previous data and lets the next use try again', async () => {
  let fail = true
  let calls = 0
  const store = createRemoteStore(['seed'], async () => {
    calls += 1
    if (fail) throw new Error('offline')
    return ['server']
  })
  store.use()
  await new Promise((resolve) => setTimeout(resolve))
  assert.deepEqual(store.get(), ['seed'])
  fail = false
  store.use()
  await new Promise((resolve) => setTimeout(resolve))
  assert.deepEqual(store.get(), ['server'])
  assert.equal(calls, 2)
})

test('banners, pages and dish flags go through the server endpoints', () => {
  const read = (file) =>
    readFileSync(new URL(`../src/api/storefront/${file}`, import.meta.url), 'utf8')
  assert.match(read('banners.ts'), /storefront\/manage\/banners/)
  assert.match(read('banners.ts'), /\/storefront\/banners/)
  assert.match(read('content.ts'), /storefront\/manage\/pages/)
  assert.match(read('content.ts'), /\/storefront\/pages/)
  assert.match(read('menuMeta.ts'), /storefront\/manage\/menu-meta/)
  assert.match(read('menuMeta.ts'), /\/storefront\/menu-meta/)
  for (const file of ['banners.ts', 'content.ts', 'menuMeta.ts'])
    assert.doesNotMatch(read(file), /createLocalStore|localStorage/, file)
})
