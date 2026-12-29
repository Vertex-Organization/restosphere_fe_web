import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const load = async (file) => {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  }).outputText
  return import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
}
const { isPollDue } = await load('src/api/realtime/polling.ts')
const { reloadQueue } = await load('src/api/realtime/reloadQueue.ts')

test('polling stays fast without the push channel and slows down with it', () => {
  assert.equal(isPollDue(false, false, 5000), true)
  assert.equal(isPollDue(true, false, 5000), false)
  assert.equal(isPollDue(true, false, 15000), true)
  assert.equal(isPollDue(false, true, 15000), false)
  assert.equal(isPollDue(false, true, 30000), true)
})

test('a change announced during a load causes exactly one more load', async () => {
  const finish = []
  const queue = reloadQueue(() => new Promise((resolve) => finish.push(resolve)))
  const first = queue.request()
  queue.request()
  queue.request()
  assert.equal(finish.length, 1, 'loads never overlap')
  finish[0]()
  await new Promise((resolve) => setTimeout(resolve))
  assert.equal(finish.length, 2)
  finish[1]()
  await first
  assert.equal(finish.length, 2)
  assert.equal(queue.isRunning(), false)
  void queue.request()
  assert.equal(finish.length, 3, 'a later change loads again')
})
