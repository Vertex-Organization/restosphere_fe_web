import assert from 'node:assert/strict'
import test from 'node:test'

const store = new Map()
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
}
const { DRAFT_TTL_MS, clearDraft, loadDraft, saveDraft } =
  await import('../src/components/sites/sea-crown/catering/bookingDraft.ts')

const filled = {
  date: '2026-12-14',
  time: '18:30',
  guests: 6,
  areaId: 'area-1',
  name: 'Nguyễn Văn A',
  phone: '0903111222',
  email: '',
  note: 'Gần cửa sổ',
  cart: { 'dish-1': 2 },
  acceptedPolicy: true,
}
const now = Date.parse('2026-12-13T02:00:00Z')

test('a filled form is restored with its dishes and unpaid booking', () => {
  store.clear()
  saveDraft({ ...filled, pending: { code: 'RS-1', phone: '0903111222' } }, now)
  const draft = loadDraft(now + 60_000)
  assert.equal(draft?.name, 'Nguyễn Văn A')
  assert.deepEqual(draft?.cart, { 'dish-1': 2 })
  assert.deepEqual(draft?.pending, { code: 'RS-1', phone: '0903111222' })
})

test('a draft older than 24 hours is dropped from storage', () => {
  store.clear()
  saveDraft(filled, now)
  assert.ok(loadDraft(now + DRAFT_TTL_MS - 1))
  assert.equal(loadDraft(now + DRAFT_TTL_MS), null)
  assert.equal(store.size, 0)
})

test('an empty form leaves no draft, and clearing removes it', () => {
  store.clear()
  saveDraft(filled, now)
  saveDraft({ ...filled, name: '', phone: '', note: '', cart: {} }, now)
  assert.equal(loadDraft(now), null)
  saveDraft(filled, now)
  clearDraft()
  assert.equal(loadDraft(now), null)
})

test('broken data is ignored', () => {
  store.clear()
  store.set('restosphere.bookingDraft', '{not json')
  assert.equal(loadDraft(now), null)
  store.set(
    'restosphere.bookingDraft',
    JSON.stringify({ ...filled, cart: { x: -1 }, savedAt: now }),
  )
  assert.equal(loadDraft(now), null)
})
