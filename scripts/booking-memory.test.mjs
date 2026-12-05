import assert from 'node:assert/strict'
import test from 'node:test'

const store = new Map()
globalThis.sessionStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
}
const { overlappingBooking, rememberBooking } =
  await import('../src/components/sites/sea-crown/catering/bookingMemory.ts')
const zone = 'Asia/Ho_Chi_Minh'

test('finds the remembered booking on the same phone that overlaps the requested slot', () => {
  store.clear()
  rememberBooking({
    code: 'RS-271126-004',
    phone: '0903 111 222',
    startsAt: '2026-11-29T12:00:00Z',
    durationMinutes: 120,
  })
  assert.equal(
    overlappingBooking('+84903111222', '2026-11-29', '19:30', 120, zone)?.code,
    'RS-271126-004',
  )
  assert.equal(overlappingBooking('0903111222', '2026-11-29', '21:00', 120, zone), undefined)
  assert.equal(overlappingBooking('0903111222', '2026-11-29', '17:00', 120, zone), undefined)
  assert.equal(overlappingBooking('0909999999', '2026-11-29', '19:30', 120, zone), undefined)
})

test('a broken or missing store never throws and finds nothing', () => {
  store.set('restosphere.myBookings', '{not json')
  assert.equal(overlappingBooking('0903111222', '2026-11-29', '19:00', 120, zone), undefined)
  store.clear()
  assert.equal(overlappingBooking('0903111222', '2026-11-29', '19:00', 120, zone), undefined)
})
