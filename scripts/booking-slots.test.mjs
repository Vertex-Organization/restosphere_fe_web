import assert from 'node:assert/strict'
import test from 'node:test'
import {
  bookingSlots,
  isBookableSlot,
  slotDate,
  isLunch,
  sessionRange,
} from '../src/components/sites/sea-crown/catering/bookingSlots.ts'

test('overnight slots check their actual calendar date for closures and the booking window', () => {
  const midnight = { time: '00:00', minutes: 1440 }
  const evening = { time: '23:30', minutes: 1410 }
  const settings = {
    lastBookableDate: '2026-12-31',
    closedDays: [{ startDate: '2026-12-02', endDate: '2026-12-03' }],
  }
  assert.equal(isBookableSlot('', midnight, settings), false)
  assert.equal(slotDate('2026-12-31', midnight), '2027-01-01')
  assert.equal(isBookableSlot('2026-12-31', midnight, settings), false)
  assert.equal(isBookableSlot('2026-12-31', evening, settings), true)
  assert.equal(isBookableSlot('2026-12-01', midnight, settings), false)
  assert.equal(isBookableSlot('2026-12-03', evening, settings), false)
  assert.equal(isBookableSlot('2026-12-03', midnight, settings), true)
})

const times = (open, close) => bookingSlots(open, close, 120).map((s) => s.time)

test('slots run every 30 minutes from opening to 120 minutes before closing', () => {
  const slots = times(10 * 60, 23 * 60)
  assert.equal(slots[0], '10:00')
  assert.equal(slots.at(-1), '21:00')
  assert.equal(slots.length, 23)
  assert.deepEqual(times(8 * 60, 12 * 60), ['08:00', '08:30', '09:00', '09:30', '10:00'])
})

test('an opening time off the half hour starts at the next half hour', () => {
  assert.deepEqual(times(10 * 60 + 15, 13 * 60), ['10:30', '11:00'])
})

test('overnight opening keeps slots past midnight in order', () => {
  const slots = bookingSlots(17 * 60, 26 * 60, 120)
  assert.equal(slots.at(-1).time, '00:00')
  assert.equal(slots.at(-1).minutes, 24 * 60)
  assert.ok(slots.every((s) => !isLunch(s)))
})

test('too short an opening gives no slot; unreadable hours keep the former grid', () => {
  assert.deepEqual(times(10 * 60, 11 * 60 + 30), [])
  const fallback = times(undefined, undefined)
  assert.equal(fallback[0], '10:00')
  assert.equal(fallback.at(-1), '21:30')
})

test('session labels follow the slots actually offered', () => {
  const slots = bookingSlots(11 * 60, 22 * 60, 120)
  assert.equal(sessionRange(slots.filter(isLunch)), '11:00 – 14:30')
  assert.equal(sessionRange(slots.filter((s) => !isLunch(s))), '15:00 – 20:00')
  assert.equal(sessionRange([]), '')
})

test('reply time: within 30 minutes on shift, otherwise 30 minutes after the next opening', async () => {
  const { replyBy } = await import('../src/components/sites/sea-crown/catering/bookingSlots.ts')
  const at = (s) => new Date(s)
  // Open 10:00–22:00.
  assert.deepEqual(replyBy(at('2026-12-15T14:00:00'), 600, 1320), { soon: true })
  // Too close to closing for a 30-minute reply: answered next morning.
  const late = replyBy(at('2026-12-15T21:45:00'), 600, 1320)
  assert.equal(late.soon, false)
  assert.equal(late.at.toString(), at('2026-12-16T10:30:00').toString())
  // Before opening: answered the same morning.
  const early = replyBy(at('2026-12-15T07:00:00'), 600, 1320)
  assert.equal(early.at.toString(), at('2026-12-15T10:30:00').toString())
  // Closed tomorrow: the day after.
  const closed = replyBy(at('2026-12-15T23:00:00'), 600, 1320, [
    { startDate: '2026-12-16', endDate: '2026-12-16' },
  ])
  assert.equal(closed.at.toString(), at('2026-12-17T10:30:00').toString())
  // Overnight shift until 01:00: 00:10 is still on shift.
  assert.deepEqual(replyBy(at('2026-12-16T00:10:00'), 600, 1500), { soon: true })
})

test('weekly hours: each date reads its own weekday, a weekly day off has no window', async () => {
  const { hoursOn, isoWeekday } =
    await import('../src/components/sites/sea-crown/catering/bookingSlots.ts')
  const weeklyHours = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) =>
    dayOfWeek === 1
      ? { dayOfWeek, open: false, openMinutes: null, closeMinutes: null }
      : dayOfWeek >= 6
        ? { dayOfWeek, open: true, openMinutes: 17 * 60, closeMinutes: 26 * 60 }
        : { dayOfWeek, open: true, openMinutes: 600, closeMinutes: 1320 },
  )
  // 14/12/2026 is a Monday, 19/12 a Saturday, 20/12 a Sunday.
  assert.equal(isoWeekday('2026-12-14'), 1)
  assert.equal(isoWeekday('2026-12-20'), 7)
  assert.equal(hoursOn('2026-12-14', { weeklyHours }), 'closed')
  assert.deepEqual(hoursOn('2026-12-15', { weeklyHours }), { open: 600, close: 1320 })
  assert.deepEqual(hoursOn('2026-12-19', { weeklyHours }), { open: 1020, close: 1560 })
  // Old servers send no weeklyHours: the single window applies.
  assert.equal(hoursOn('2026-12-14', {}), undefined)
  assert.equal(hoursOn('', { weeklyHours }), undefined)
  // Saturday 17:00–02:00: last arrival 00:00 the next morning.
  assert.deepEqual(times(1020, 1560).slice(-2), ['23:30', '00:00'])
})

test('reply time skips a weekly day off and follows each day opening', async () => {
  const { replyBy } = await import('../src/components/sites/sea-crown/catering/bookingSlots.ts')
  const weeklyHours = [1, 2, 3, 4, 5, 6, 7].map((dayOfWeek) =>
    dayOfWeek === 1
      ? { dayOfWeek, open: false }
      : { dayOfWeek, open: true, openMinutes: dayOfWeek === 2 ? 660 : 600, closeMinutes: 1320 },
  )
  // Sunday 13/12 late: Monday is off, Tuesday opens at 11:00.
  const reply = replyBy(new Date('2026-12-13T23:00:00'), 600, 1320, [], weeklyHours)
  assert.equal(reply.soon, false)
  assert.equal(reply.at.toString(), new Date('2026-12-15T11:30:00').toString())
  // Monday midday: closed all day, so not answered soon.
  assert.equal(replyBy(new Date('2026-12-14T12:00:00'), 600, 1320, [], weeklyHours).soon, false)
  assert.deepEqual(replyBy(new Date('2026-12-15T12:00:00'), 600, 1320, [], weeklyHours), {
    soon: true,
  })
})
