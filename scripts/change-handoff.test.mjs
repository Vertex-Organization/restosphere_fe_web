import assert from 'node:assert/strict'
import test from 'node:test'

const store = new Map()
globalThis.sessionStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
}
const { forgetGrant, forgetSearch, handOverGrant, handOverSearch, readGrant, readSearch } =
  await import('../src/components/sites/sea-crown/catering/changeHandoff.ts')

const grant = { token: 't-1', reservation: { code: 'RS-131226-001', phone: '0903111222' } }
const now = Date.parse('2026-12-13T02:00:00Z')

test('a verified booking reaches the booking form until it is dropped', () => {
  store.clear()
  handOverGrant(grant, now)
  assert.deepEqual(readGrant(now + 60_000), grant)
  assert.deepEqual(readGrant(now + 60_000), grant)
  forgetGrant()
  assert.equal(readGrant(now + 60_000), null)
})

test('a grant older than the token is dropped', () => {
  store.clear()
  handOverGrant(grant, now)
  assert.equal(readGrant(now + 31 * 60_000), null)
})

test('a broken saved grant is ignored', () => {
  store.clear()
  store.set('restosphere.changeGrant', '{oops')
  assert.equal(readGrant(now), null)
})

test('the search handed over from the duplicate notice is read until dropped', () => {
  store.clear()
  handOverSearch(' 0903111222 ')
  assert.equal(readSearch(), '0903111222')
  forgetSearch()
  assert.equal(readSearch(), '')
})
