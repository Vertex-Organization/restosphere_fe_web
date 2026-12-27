import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const js = ts.transpileModule(fs.readFileSync('src/hooks/toastTiming.ts', 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
}).outputText
const { toastDuration, remainingAfterPause, TOAST_RESUME_MIN_MS } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
)

test('toasts hide after 4-6 s, errors stay longer', () => {
  const success = toastDuration('success')
  const error = toastDuration('error')
  assert.ok(success >= 4000 && success <= 6000)
  assert.ok(error > success && error <= 10000)
})

test('pausing keeps the time that was left', () => {
  assert.equal(remainingAfterPause(5000, 1000), 4000)
})

test('a toast never resumes with less than the minimum', () => {
  assert.equal(remainingAfterPause(5000, 4900), TOAST_RESUME_MIN_MS)
  assert.equal(remainingAfterPause(1000, 5000), TOAST_RESUME_MIN_MS)
})

test('a negative elapsed time does not extend the toast', () => {
  assert.equal(remainingAfterPause(5000, -300), 5000)
})
