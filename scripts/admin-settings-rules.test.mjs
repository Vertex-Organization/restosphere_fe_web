import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const source = fs.readFileSync(
  new URL('../src/api/admin/settingsRules.ts', import.meta.url),
  'utf8',
)
const js = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
}).outputText
const { bankError, preorderLeadError, trimBank } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
)

const billing = { serviceChargePercent: 5, vatPercent: 8, bankAccount: '' }

test('preorder lead minutes accept whole numbers from 10 to 180', () => {
  assert.equal(preorderLeadError(10), '')
  assert.equal(preorderLeadError(180), '')
  assert.notEqual(preorderLeadError(9), '')
  assert.notEqual(preorderLeadError(181), '')
  assert.notEqual(preorderLeadError(30.5), '')
  assert.notEqual(preorderLeadError(Number.NaN), '')
})

test('an empty bank account is allowed', () => {
  assert.equal(bankError(billing), '')
})

test('bank account needs 6 to 20 digits and a 6-digit BIN', () => {
  assert.equal(bankError({ ...billing, bankAccount: ' 0123456789 ', bankBin: '970436' }), '')
  assert.notEqual(bankError({ ...billing, bankAccount: '12345', bankBin: '970436' }), '')
  assert.notEqual(bankError({ ...billing, bankAccount: '12ab5678', bankBin: '970436' }), '')
  assert.notEqual(bankError({ ...billing, bankAccount: '0123456789' }), '')
  assert.notEqual(bankError({ ...billing, bankBin: '97043' }), '')
})

test('bank fields are trimmed before saving', () => {
  const saved = trimBank({ ...billing, bankAccount: ' 0123456789 ', bankName: ' VCB ' })
  assert.equal(saved.bankAccount, '0123456789')
  assert.equal(saved.bankName, 'VCB')
  assert.equal(saved.bankBin, '')
})
